/* ============================================================
   銘柄図鑑 — KABU DEX v2
   ・生態調査記録: kabu-researchの投資メモ全文を銘柄ごとに蓄積
   ・レベルで進化するカードビジュアル(ステージ1〜4)
   ・鮮度ゲージ / パーティ編成分析 / 実績バッジ / AI下書き
   保存: window.storage
     - 図鑑本体: kabu-zukan-v1 (既存データを引き継ぐ)
     - 調査記録: kabu-notes:{銘柄id} (銘柄ごとに独立保存)
   ============================================================ */

import { useState, useEffect, useRef } from "react";
import { storage } from "./lib/storage.js";
import { AiAssistant } from "./components/AiAssistant.jsx";
import { GraduationModal, AlbumView } from "./components/Album.jsx";
import { AnalysisView } from "./components/Analysis.jsx";
import { DetailModal } from "./components/DetailModal.jsx";
import { FindModal } from "./components/FindModal.jsx";
import { DexCard } from "./components/DexCard.jsx";
import { Heatmap } from "./components/Heatmap.jsx";
import { RanchView } from "./components/Ranch.jsx";
import { StockForm } from "./components/StockForm.jsx";
import { TriggerCheckModal, dueForCheck } from "./components/TriggerCheck.jsx";
import { FxLayer, EvoCeremony, ShinyCeremony, SpecialCeremony, burstConfetti } from "./components/fx.jsx";
import { BadgeModal, DataPortModal } from "./components/modals.jsx";
import { NoteEditor } from "./components/notes.jsx";
import { btnStyle, PressButton, FilterChip, pageStyle } from "./components/ui.jsx";
import { SHINY_RATE, STORAGE_KEY, noteKey, TYPES, STATUSES, ACHIEVEMENTS, SEED, BACKUP_FORMAT } from "./data/constants.js";
import { evoPoolFor, rollEvoFx, applyEvoFxRoll } from "./data/evolution.js";
import { SPECIAL_RATE } from "./data/species.js";
import { getSpecials, loadSpecialPack, mergeSpecialPack, clearSpecialPack, parseSpecialPack } from "./lib/specials.js";
import { wishOfToday, wishDone, anniversaries } from "./lib/wish.js";
import { WishCard } from "./components/WishCard.jsx";
import { recordStamp, streaks, loadActivity, recordActivity, seedActivity, ACTIVITY_KEY } from "./lib/activity.js";
import { sfx, soundEnabled, setSoundEnabled } from "./lib/sound.js";
import { initSync, getSyncState, onSyncState } from "./lib/sync.js";
import { enableTilt, disableTilt, restoreTilt, tiltOn, tiltSupported, onTiltChange } from "./lib/cardfx.js";
import { fetchHeldQuotes, fetchQuotesOf, stopLossStateOf, stopLossLabelOf, pnlOf, fmtMoney } from "./lib/holdings.js";
import { hasAim, aimStateOf, aimTextOf, AIM_COLOR } from "./lib/aim.js";
import { dueReviews } from "./lib/plan.js";
import { PortfolioSummary } from "./components/PortfolioSummary.jsx";
import { DailyView } from "./components/DailyView.jsx";
import { applyTrades } from "./lib/lots.js";
import { starsOf, calcLevel, stageOf, freshInfo, evalAchievements, discoveredSpecies, speciesKey, titleOf } from "./lib/stock.js";
import { CollectionDexModal } from "./components/CollectionDex.jsx";
import { AssetTabs, TotalView, FundsView } from "./components/AssetViews.jsx";
import { useFunds, loadFunds } from "./lib/useFunds.js";
import { hasFunds } from "./lib/funds.js";
import { guardianFrom } from "./lib/guardian.js";
import { mergeFunds, mergeLoans } from "./lib/sync.js";
import { useLoans, readLoans } from "./lib/useLoans.js";
import { hasLoans } from "./lib/loans.js";
import { LoansView } from "./components/Loans.jsx";
import { openLots, dueLots } from "./lib/margin.js";
import { collectionOf } from "./lib/collection.js";
import { withRebornInit } from "./lib/reborn.js";
import { withGraduations, archiveGraduation, isGraduateId, ownerIdOf, updateGraduate } from "./lib/graduation.js";
import { today, uid, daysSince } from "./lib/util.js";
import { StockTop } from "./components/StockTop.jsx";

/* 図鑑の並び替え。並びは見やすさのためで、銘柄の優劣やおすすめ順ではない(CLAUDE.md) */
const SORTS = [
  ["no", "図鑑No.順"], ["new", "登録が新しい順"], ["name", "名前順"], ["lv", "研究Lvが高い順"],
  ["recent", "最近調べた順"], ["stale", "ご無沙汰順"],
  ["pnlHi", "含み損益率が高い順"], ["pnlLo", "含み損益率が低い順"], ["value", "評価額が大きい順"],
];
const sortStocks = (list, key, quotes) => {
  const pnl = (s) => pnlOf(s, quotes[s.id]);
  const lastBy = (f) => (a, b) => { const x = f(a), y = f(b); if (x === null && y === null) return (a.no || 0) - (b.no || 0); if (x === null) return 1; if (y === null) return -1; return y - x || (a.no || 0) - (b.no || 0); };
  const cmp = {
    no: (a, b) => (a.no || 0) - (b.no || 0),
    new: (a, b) => (b.no || 0) - (a.no || 0),
    name: (a, b) => String(a.name).localeCompare(String(b.name), "ja"),
    lv: lastBy((s) => calcLevel(s)),
    recent: (a, b) => String(b.lastResearch || "").localeCompare(String(a.lastResearch || "")) || (a.no || 0) - (b.no || 0),
    stale: (a, b) => String(a.lastResearch || "").localeCompare(String(b.lastResearch || "")) || (a.no || 0) - (b.no || 0),
    pnlHi: lastBy((s) => (pnl(s) ? pnl(s).pct : null)),
    pnlLo: lastBy((s) => (pnl(s) ? -pnl(s).pct : null)),
    // 円とドルは比べられないので、円の銘柄→ドルの銘柄の順にそれぞれ大きい順
    value: lastBy((s) => { const p = pnl(s); return p ? (p.currency === "JPY" ? 1e15 : 0) + p.value : null; }),
  }[key] || ((a, b) => (a.no || 0) - (b.no || 0));
  return [...list].sort(cmp);
};

/* 売却の記録から空欄を落とす(保存データを汚さない) */
const SALE_KEYS = ["buyDate", "soldAt", "avgPrice", "shares", "sellShares", "sellPrice", "sellReason"];
const cleanSale = (sale) => {
  const out = {};
  SALE_KEYS.forEach((k) => { if (sale[k] !== undefined && sale[k] !== "" && sale[k] !== null) out[k] = sale[k]; });
  return out;
};

export default function KabuDex() {
  const [stocks, setStocks] = useState(null);
  const [notesCache, setNotesCache] = useState({});
  const [notesLoading, setNotesLoading] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [formMode, setFormMode] = useState(null); // null|'add'|'edit'
  const [panel, setPanel] = useState(null); // null|'noteEditor'|'ai'|'party'|'badges'
  const [filterType, setFilterType] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [finding, setFinding] = useState(false); // 📚 調査記録の横断検索を開いているか
  const [findFocus, setFindFocus] = useState(null); // 検索結果から開いた詳細で、移動する先
  const findMemo = useRef({}); // 詳細から戻ったときに復元する、探した言葉と位置
  const [sortKey, setSortKey] = useState(() => { try { return localStorage.getItem("kabu-dex-sort") || "no"; } catch (e) { return "no"; } });
  const changeSort = (k) => { setSortKey(k); try { localStorage.setItem("kabu-dex-sort", k); } catch (e) { /* 表示だけ */ } };
  const [saveState, setSaveState] = useState("");
  const [getFlash, setGetFlash] = useState(null);
  const [evoFlash, setEvoFlash] = useState(null); // {stock, stage, tier} 進化セレモニー
  const [shinyFlash, setShinyFlash] = useState(null); // 色違い当選セレモニー(進化と重なったら後で表示)
  const [specialFlash, setSpecialFlash] = useState(null); // 特別キャラ当選セレモニー
  const [specialsVer, setSpecialsVer] = useState(0); // とくべつパックの読み込み・変更で描き直すため
  useEffect(() => { loadSpecialPack().then(() => setSpecialsVer((v) => v + 1)); }, []);
  const importSpecialPack = async (data) => {
    const list = parseSpecialPack(data);
    if (!list || !list.length) return null;
    const next = await mergeSpecialPack(list);
    setSpecialsVer((v) => v + 1);
    return next;
  };
  const removeSpecialPack = async () => { await clearSpecialPack(); setSpecialsVer((v) => v + 1); };
  const [topOpen, setTopOpen] = useState(null); // 図鑑の上: null|"notice"(お知らせ)|"heat"(あしあと)
  const [wish, setWish] = useState(null); // 🎯今日のおねがい {date, kind, id}
  const [alertOpen, setAlertOpen] = useState(null); // 🚨👀を開いているタブ(図鑑以外)
  const [filterOpen, setFilterOpen] = useState(false); // しぼりこみを開いているか
  const [view, setView] = useState("dex"); // 'dex'|'ranch'|'analysis'|'album'
  const fund = useFunds(); // 🌳積立
  const loan = useLoans(); // 🏦借入(総資産などには入れない)
  const [segPick, setSegPick] = useState(() => { try { return localStorage.getItem("kabu-asset-seg") || ""; } catch (e) { return ""; } }); // 分析タブ: all|stock|fund
  const pickSeg = (k) => { setSegPick(k); try { localStorage.setItem("kabu-asset-seg", k); } catch (e) { /* 表示だけ */ } };
  const seg = segPick || (hasFunds(fund.funds) ? "all" : "stock");
  const goSeg = (k) => { pickSeg(k); setView("analysis"); window.scrollTo({ top: 0 }); };
  const [graduating, setGraduating] = useState(null); // 卒業式モーダル対象のstock
  const [activity, setActivity] = useState(null); // 草カレンダー用 {days, seeded}
  const [soundOn, setSoundOn] = useState(soundEnabled());
  const [quotes, setQuotes] = useState({}); // 保有銘柄の参考株価(カード・警告・牧場で共有)
  const [tilt, setTilt] = useState(false); // カードを端末の傾きで動かすか(iOSは許可が必要)
  const [checkNagDismissed, setCheckNagDismissed] = useState(() => {
    try { return localStorage.getItem("kabu-checknag") === today(); } catch (e) { return false; }
  });
  // 最終バックアップ日(書き出し成功時に記録)。データ消失対策のリマインダー用
  const [lastBackup, setLastBackup] = useState(() => {
    try { return localStorage.getItem("kabu-lastbackup") || ""; } catch (e) { return ""; }
  });
  const [backupNagDismissed, setBackupNagDismissed] = useState(() => {
    try { return localStorage.getItem("kabu-backupnag") === today(); } catch (e) { return false; }
  });

  /* 読み込み(初回のみ。1回リトライ。失敗時は既存データを守るため上書きしない) */
  useEffect(() => {
    (async () => {
      let data = null;
      let readOk = false;
      for (let attempt = 0; attempt < 2 && !readOk; attempt++) {
        try {
          const res = await storage.get(STORAGE_KEY);
          if (res && res.value) data = JSON.parse(res.value);
          readOk = true; // 取得処理自体は成功(キー未作成で例外の場合はリトライへ)
        } catch (e) {
          await new Promise((r) => setTimeout(r, 400)); // 一時的な失敗に備えて再試行
        }
      }
      if (!data || !Array.isArray(data.stocks)) {
        data = { stocks: SEED.map((s, i) => ({ ...s, id: uid(), no: i + 1, noteCount: 0, lastResearch: "" })) };
        // 読み込みが2回とも例外だった場合は、既存データが生きている可能性があるため上書きしない
        if (readOk) {
          try { await storage.set(STORAGE_KEY, JSON.stringify(data)); } catch (e) { /* 後続保存で再試行 */ }
        } else {
          setSaveState("⚠ 保存データを読み込めませんでした（上書きは行っていません。開き直してみてください）");
          setTimeout(() => setSaveState(""), 6000);
        }
      }
      // v1→v2移行: 不足フィールドを補完(既存データは壊さない)
      // withRebornInit: 🔮転生の最初の持ち点(これまでの研究の半分)を一度だけ与える。次に保存したときに書き込まれる
      // withGraduations: 以前の「再リリース」で卒業の記録が銘柄に残ったままの子を、卒業の控え(graduations)へ移す
      const migrated = data.stocks.map((s) => withGraduations(withRebornInit({
        noteCount: 0, lastResearch: "", triggers: [], logs: [], bullets: [], risks: [], ...s,
      })));
      setStocks(migrated);
      // 草カレンダー: 初回のみ既存のメモ・記録の日付から過去の活動を復元
      const act = await seedActivity(migrated, async (id) => {
        const res = await storage.get(noteKey(id));
        return res && res.value ? JSON.parse(res.value) : [];
      });
      setActivity(act);
    })();
  }, []);

  /* ☁️ 同期: 読み込みが終わってから開始。別の端末の変更を取り込んだら画面を読み直す */
  const [syncSt, setSyncSt] = useState(getSyncState());
  const loaded = stocks !== null;
  useEffect(() => {
    if (!loaded) return;
    const off = onSyncState(setSyncSt);
    initSync(async () => {
      try {
        const res = await storage.get(STORAGE_KEY);
        const data = res && res.value ? JSON.parse(res.value) : null;
        if (data && Array.isArray(data.stocks)) {
          setStocks(data.stocks.map((s) => withGraduations(withRebornInit({ noteCount: 0, lastResearch: "", triggers: [], logs: [], bullets: [], risks: [], ...s }))));
        }
      } catch (e) { /* 読めなければ今の表示のまま */ }
      // 開いている記録は読み直す(localStorageは同期読みできるので更新関数の中で読む)
      setNotesCache((prev) => {
        const n = {};
        Object.keys(prev).forEach((id) => {
          try { const v = localStorage.getItem(noteKey(id)); n[id] = v ? JSON.parse(v) : []; } catch (e) { n[id] = []; }
        });
        return n;
      });
      setActivity(await loadActivity());
      fund.setFunds(await loadFunds());
      loan.setLoans(await readLoans());
    });
    return off;
  }, [loaded]);

  /* カードの傾き演出: 前回オンなら復帰(iOSは許可が要るのでボタン待ち)。状態はボタン表示に反映 */
  useEffect(() => {
    restoreTilt();
    setTilt(tiltOn());
    return onTiltChange(setTilt);
  }, []);

  /* 保有情報のある銘柄の参考株価をまとめて取得。失敗しても本体には影響しない */
  const holdSig = (stocks || [])
    .map((s) => `${s.id}:${s.status}:${s.shares}:${s.avgPrice}:${s.stopLossPct}:${openLots(s).length}:${hasAim(s) ? "aim" : ""}`)
    .join("|");
  useEffect(() => {
    if (!stocks) return;
    let alive = true;
    // 保有銘柄に加えて、👀ねらいめライン(指値)のあるウォッチ銘柄の株価も取る
    Promise.all([fetchHeldQuotes(stocks), fetchQuotesOf(stocks.filter(hasAim))])
      .then(([held, aim]) => { if (alive) setQuotes({ ...aim, ...held }); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holdSig]);

  const persist = async (next) => {
    setStocks(next);
    try {
      setSaveState("保存中…");
      const ok = await storage.set(STORAGE_KEY, JSON.stringify({ stocks: next }));
      setSaveState(ok ? "✓ 保存済み" : "⚠ 保存に失敗");
    } catch (e) {
      setSaveState("⚠ 保存に失敗（再操作で再試行）");
    }
    setTimeout(() => setSaveState(""), 2000);
  };

  /* ステージ跨ぎ検知つきの銘柄更新。進化の瞬間に:
     1) 進化タイプをセクター別プールから抽選して永久保存(姿の決定論は保存で維持)
     2) 演出ガチャ(超レア5%/レア25%/通常70%・レア以上は種類も)を抽選。最高レアは実績用、種類は なごり として保存 */
  const persistWithEvoCheck = (next, id) => {
    const before = stocks.find((s) => s.id === id);
    let after = next.find((s) => s.id === id);
    if (before && after) {
      const s1 = stageOf(calcLevel(before)).no;
      const s2 = stageOf(calcLevel(after)).no;
      if (s2 === s1 && starsOf(after) > starsOf(before)) { // デンセツの★が増えた: 進化と同じ確率で演出を引く(なごりも、上の階級なら入れ替わる)
        const star = starsOf(after), roll = rollEvoFx();
        after = applyEvoFxRoll(after, roll, s2, today(), star);
        next = next.map((s) => (s.id === id ? after : s));
        setEvoFlash({ stock: after, stage: stageOf(calcLevel(after)), tier: roll.tier, kind: roll.kind, star });
      }
      if (s2 > s1) {
        let evoPattern = after.evoPattern;
        if (!evoPattern) {
          const pool = evoPoolFor(after.type);
          evoPattern = pool[Math.floor(Math.random() * pool.length)];
        }
        const roll = rollEvoFx(); // {tier, kind}。レア以上は なごり(evoFx)が残る
        after = applyEvoFxRoll({ ...after, evoPattern }, roll, s2, today());
        next = next.map((s) => (s.id === id ? after : s));
        setEvoFlash({ stock: after, stage: stageOf(calcLevel(after)), tier: roll.tier, kind: roll.kind });
      }
    }
    persist(next);
  };

  const addStock = (f) => {
    const maxNo = stocks.reduce((m, s) => Math.max(m, s.no || 0), 0);
    let ns = { ...f, id: uid(), no: maxNo + 1, logs: f.logs || [], noteCount: 0, lastResearch: "", createdAt: today(), rebornSpent: 0 }; // createdAt=であった日(カードのうら面)
    // 特別キャラの抽選は「初めて登録したとき」の1回だけ(オーナー要望: 愛着が湧いた頃に姿が変わるのはショック)。
    // 外れたら従来どおり証券コードで決まるセクターの種族。当選は永久保存(不変条件6)
    const pool = getSpecials(); // とくべつパックを読み込んだ端末でだけ抽選される
    const wonSpecial = pool.length > 0 && Math.random() < SPECIAL_RATE;
    if (wonSpecial) ns = { ...ns, special: pool[Math.floor(Math.random() * pool.length)].key, specialAt: today() };
    persist([...stocks, ns]);
    setFormMode(null);
    recordActivity().then(setActivity);
    if (wonSpecial) { setSpecialFlash(ns); return; } // 当選時は登録の演出の代わりに特別キャラのセレモニー
    // 🔍 はじめて出会う種族なら、ひとこと添える(コレクション図鑑)
    const newSpecies = !discoveredSpecies(stocks).has(speciesKey(ns));
    setGetFlash({ icon: "🎉", text: `${ns.name} を図鑑に登録した！${newSpecies ? "\n🔍 あたらしい種族と出会った！" : ""}` });
    sfx("get");
    if (newSpecies) setTimeout(() => sfx("dexFound"), 450);
    burstConfetti(30);
    setTimeout(() => setGetFlash(null), newSpecies ? 2800 : 2000);
  };

  const updateStock = (updated, openEdit) => {
    if (openEdit) { setFindFocus(null); setFormMode("edit"); return; }
    // リリース(→sold)は即保存せず卒業式モーダルへ(「学んだこと」を書いてから確定)
    const before = stocks.find((s) => s.id === updated.id);
    if (updated.status === "sold" && before && before.status !== "sold") {
      if (openLots(before).length) { window.alert("⚖️ 信用の建玉が残っています。先に研究タブの「信用取引」で「返済した」を記録してから、リリースしてください。"); return; }
      setGraduating(before);
      return;
    }
    // 卒業→ウォッチ/保有に戻す(再リリース): 卒業の記録は graduations に控えて、アルバム・資産の推移に残す(lib/graduation.js)
    const next = before && before.status === "sold" && updated.status !== "sold" ? archiveGraduation(before, updated) : updated;
    persist(stocks.map((s) => (s.id === updated.id ? next : s)));
  };

  /* 卒業式の確定: 学んだこと(lesson)と卒業日を保存してアルバム入り */
  const confirmGraduation = ({ lesson, ...sale }) => {
    const g = graduating;
    setGraduating(null);
    setSelectedId(null);
    persist(stocks.map((s) => (s.id === g.id ? { ...s, ...cleanSale(sale), status: "sold", soldAt: sale.soldAt || today(), lesson } : s)));
    sfx("fanfare");
    burstConfetti(50);
    recordActivity().then(setActivity); // 振り返りも研究行動として草に記録
    setGetFlash({ icon: "🕊️", text: `${g.name} が卒業しました。おもいでは🎓アルバムに` });
    setTimeout(() => setGetFlash(null), 2600);
  };

  /* 売買の記録(アルバムから編集)。空欄はフィールドごと消す */
  const saveTrade = (id, sale) => {
    if (isGraduateId(id)) { persist(updateGraduate(stocks, id, sale)); return; } // 前回までの卒業(アルバム)
    persist(stocks.map((s) => {
      if (s.id !== id) return s;
      const ns = { ...s, ...cleanSale(sale) };
      Object.keys(sale).forEach((k) => { if (sale[k] === "" || sale[k] == null) delete ns[k]; });
      return ns;
    }));
  };

  /* 売買の記録(買い増し・一部売却)。株数・平均取得単価・購入日は記録から計算し直して保存する(lib/lots.js) */
  const saveTrades = (id, trades) => {
    persist(stocks.map((s) => (s.id === id ? applyTrades(s, trades) : s)));
  };

  // 🎯 今日のおねがい: 読み込めたら決め、かなったらスタンプ(1日1つ)
  useEffect(() => {
    if (!activity || !stocks.length) return;
    const w = wishOfToday(stocks);
    setWish((p) => (p && w && p.date === w.date && p.id === w.id && p.kind === w.kind ? p : w));
    if (w && !(activity.stamps || {})[w.date] && wishDone(w, stocks.find((s) => s.id === w.id))) {
      recordStamp().then((d) => { if (d) { setActivity(d); sfx("sparkle"); } });
    }
  }, [stocks, activity]);

  /* 銘柄の項目をそのまま書き換える(鮮度は更新しない=不変条件3)。
     クイックメモの編集・削除と、決算日の欄(自動取り込みを含む)で使う */
  const patchStock = (id, patch, replace = false) => {
    // replace=true は銘柄をまるごと差し替える(🔮転生で項目を消す=ユニークキャラから元の種族へ戻す、など)
    persist(stocks.map((s) => (s.id === id ? (replace ? patch : { ...s, ...patch }) : s)));
  };

  const saveLesson = (id, text) => {
    if (isGraduateId(id)) { persist(updateGraduate(stocks, id, { lesson: text })); return; }
    persist(stocks.map((s) => (s.id === id ? { ...s, lesson: text } : s)));
  };

  /* 分析タブの手入力指標。空オブジェクトならフィールドごと消して自動取得に戻す */
  const saveFundamentals = (id, values) => {
    persist(stocks.map((s) => {
      if (s.id !== id) return s;
      const ns = { ...s };
      if (values && Object.keys(values).length > 0) ns.fundamentals = values;
      else delete ns.fundamentals;
      return ns;
    }));
  };

  const saveEdit = (f) => {
    persist(stocks.map((s) => {
      if (s.id !== selectedId) return s;
      const ns = { ...s, ...f, id: s.id, no: s.no, logs: s.logs, noteCount: s.noteCount, lastResearch: s.lastResearch };
      // 売買の記録がある銘柄は、はじめの保有を直したら株数・平均取得単価・購入日を計算し直す(空の行は捨てる)
      if (Array.isArray(ns.trades)) return applyTrades(ns, ns.trades.filter((t) => Number(t.shares) > 0 && Number(t.price) > 0));
      return ns;
    }));
    setFormMode(null);
  };

  const deleteStock = async (id) => {
    persist(stocks.filter((s) => s.id !== id));
    setSelectedId(null);
    try { await storage.delete(noteKey(id)); } catch (e) { /* 記録なしならOK */ }
    setNotesCache((c) => { const n = { ...c }; delete n[id]; return n; });
  };

  const addLogEntry = (id, text) => {
    const next = stocks.map((s) => (s.id === id ? { ...s, logs: [...s.logs, { date: today(), text }], lastResearch: today() } : s));
    persistWithEvoCheck(next, id);
    sfx("levelup");
    recordActivity().then(setActivity);
  };

  /* トリガー点検の回答: ✓無事は点検日のみ更新(鮮度は触らない=不変条件3)。
     ⚠崩れたかもはメモをクイック記録として残す(こちらは調査なので鮮度も更新) */
  const answerTriggerCheck = (id, result, text) => {
    let next = stocks.map((s) => (s.id === id ? { ...s, lastTriggerCheck: today() } : s));
    if (result === "warn" && text) {
      next = next.map((s) => (s.id === id ? { ...s, logs: [...s.logs, { date: today(), text }], lastResearch: today() } : s));
    }
    persistWithEvoCheck(next, id);
    recordActivity().then(setActivity);
  };

  /* ---- 生態調査記録の読み書き ---- */
  const loadNotes = async (stockId) => {
    if (notesCache[stockId]) return;
    setNotesLoading(true);
    let notes = [];
    try {
      const res = await storage.get(noteKey(stockId));
      if (res && res.value) notes = JSON.parse(res.value);
      if (!Array.isArray(notes)) notes = [];
    } catch (e) { notes = []; }
    setNotesCache((c) => ({ ...c, [stockId]: notes }));
    setNotesLoading(false);
  };

  const saveNotes = async (stockId, notes, touch) => {
    const prev = notesCache[stockId] || [];
    setNotesCache((c) => ({ ...c, [stockId]: notes }));
    try {
      await storage.set(noteKey(stockId), JSON.stringify(notes));
    } catch (e) {
      // 保存できなかったらキャッシュを巻き戻す(見た目と保存内容のズレを防ぐ)
      setNotesCache((c) => ({ ...c, [stockId]: prev }));
      setSaveState("⚠ 記録の保存に失敗しました。もう一度お試しください");
      setTimeout(() => setSaveState(""), 3000);
      return false;
    }
    // touch=true(記録の追加)のときだけ鮮度(最終調査日)を更新。削除では更新しない
    // 色違い抽選: 記録の追加ごとに5%。当選は永久保存(削除では抽選しない)
    let wonShiny = false;
    const next = stocks.map((s) => {
      if (s.id !== stockId) return s;
      let ns = { ...s, noteCount: notes.length, lastResearch: touch ? today() : s.lastResearch };
      if (touch && !s.shiny && Math.random() < SHINY_RATE) {
        ns = { ...ns, shiny: true, shinyAt: today() };
        wonShiny = true;
      }
      return ns;
    });
    persistWithEvoCheck(next, stockId);
    if (touch) {
      recordActivity().then(setActivity);
      if (wonShiny) setShinyFlash(next.find((s) => s.id === stockId));
    }
    return true;
  };

  const addNote = async (note) => {
    const cur = notesCache[selectedId] || [];
    const ok = await saveNotes(selectedId, [...cur, note], true);
    if (ok) setPanel(null); // 失敗時はエディタを開いたままにして入力を守る
    return ok;
  };

  const deleteNote = async (noteId) => {
    const cur = notesCache[selectedId] || [];
    await saveNotes(selectedId, cur.filter((n) => n.id !== noteId), false);
  };

  const saveAiDraft = async (text) => {
    const cur = notesCache[selectedId] || [];
    const ok = await saveNotes(selectedId, [...cur, { id: uid(), date: today(), title: "AI下書き（要検証）", body: text, diff: "", ai: true }], true);
    if (ok) setPanel(null);
    return ok;
  };

  /* ---- バックアップ(エクスポート/インポート) ---- */
  const exportAll = async () => {
    const notes = {};
    for (const s of stocks) {
      if (notesCache[s.id]) { notes[s.id] = notesCache[s.id]; continue; }
      try {
        const res = await storage.get(noteKey(s.id));
        if (res && res.value) {
          const arr = JSON.parse(res.value);
          if (Array.isArray(arr)) notes[s.id] = arr;
        }
      } catch (e) { /* 壊れた記録キーはアプリ本体でも読めないためスキップ */ }
    }
    const act = await loadActivity(); // 草カレンダーの活動履歴も含める(format 2)
    const sp = getSpecials();
    return { app: "kabu-dex", format: BACKUP_FORMAT, exportedAt: new Date().toISOString(), stocks, notes, activity: act, ...(hasFunds(fund.funds) ? { funds: fund.funds } : {}), ...(hasLoans(loan.loans) ? { loans: loan.loans } : {}),
      ...(sp.length ? { specialPack: { format: "kabu-special-pack", version: 1, specials: sp } } : {}) };
  };

  /* 書き出しが完了したら最終バックアップ日を記録(リマインダーの起点) */
  const markBackupDone = () => {
    const d = today();
    setLastBackup(d);
    setBackupNagDismissed(true); // 今日はもう催促しない
    try { localStorage.setItem("kabu-lastbackup", d); } catch (e) { /* 保存不可でも本体は動く */ }
  };

  /* 草カレンダーの取り込み: replaceは上書き、mergeは日ごとに大きい方を採用(二重加算を防ぐ) */
  const importActivity = async (data, mode) => {
    const src = data.activity && typeof data.activity.days === "object" ? data.activity : null;
    if (!src) return;
    const cur = await loadActivity();
    const days = mode === "replace" ? { ...src.days } : { ...cur.days };
    if (mode !== "replace") {
      for (const [d, n] of Object.entries(src.days)) days[d] = Math.max(days[d] || 0, n);
    }
    const merged = { days, stamps: { ...(mode === "replace" ? {} : cur.stamps || {}), ...(data.activity.stamps || {}) }, seeded: true };
    try { await storage.set(ACTIVITY_KEY, JSON.stringify(merged)); } catch (e) { /* 草は派生データなので失敗しても本体に影響なし */ }
    setActivity(merged);
  };

  const importAll = async (data, mode) => {
    // 🌳積立: 置き換え=控えの内容に / 追加=今の記録に無いものだけ足す
    if (data.funds && hasFunds(data.funds)) await fund.save(mode === "replace" ? data.funds : mergeFunds(null, fund.funds, data.funds));
    if (data.loans && hasLoans(data.loans)) await loan.save(mode === "replace" ? data.loans : mergeLoans(null, loan.loans, data.loans));
    // バックアップに入っているとくべつパックも戻す(同じキーは上書き)
    const sp = data.specialPack ? parseSpecialPack(data.specialPack) : null;
    if (sp && sp.length) { await mergeSpecialPack(sp); setSpecialsVer((v) => v + 1); }
    const srcNotes = data.notes && typeof data.notes === "object" ? data.notes : {};
    // 読み込み時のv1→v2移行と同じ補完(バックアップが古い形式でも壊さない)
    const normalize = (s) => withGraduations(withRebornInit({ noteCount: 0, lastResearch: "", triggers: [], logs: [], bullets: [], risks: [], ...s }));
    const valid = data.stocks.filter((s) => s && s.name && s.code != null);
    const countNotes = (m) => Object.values(m).reduce((a, n) => a + n.length, 0);

    if (mode === "replace") {
      // 内部IDは発行し直す: 記録は新キーに書き込み→最後に図鑑本体を書く順にすることで、
      // 途中で保存が失敗しても既存データが無傷で残る(旧記録キーの削除は成功後)
      const nextStocks = [];
      const nextNotes = {};
      valid.forEach((s, i) => {
        const id = uid();
        const notes = Array.isArray(srcNotes[s.id]) ? srcNotes[s.id] : [];
        nextStocks.push({ ...normalize(s), id, no: s.no || i + 1, noteCount: notes.length });
        nextNotes[id] = notes;
      });
      for (const [id, notes] of Object.entries(nextNotes)) {
        if (notes.length > 0) await storage.set(noteKey(id), JSON.stringify(notes));
      }
      await storage.set(STORAGE_KEY, JSON.stringify({ stocks: nextStocks }));
      for (const s of stocks) {
        try { await storage.delete(noteKey(s.id)); } catch (e) { /* 残っても実害なし */ }
      }
      setStocks(nextStocks);
      setNotesCache(nextNotes);
      setSelectedId(null);
      await importActivity(data, mode);
      return { stockCount: nextStocks.length, noteCount: countNotes(nextNotes), skipped: 0 };
    }

    // merge: 証券コードが未登録の銘柄だけ追加し、既存データには一切触らない
    const existing = new Set(stocks.map((s) => String(s.code).toUpperCase()));
    let maxNo = stocks.reduce((m, s) => Math.max(m, s.no || 0), 0);
    const added = [];
    const addedNotes = {};
    let skipped = 0;
    for (const s of valid) {
      const codeKey = String(s.code).toUpperCase();
      if (existing.has(codeKey)) { skipped++; continue; }
      existing.add(codeKey);
      const id = uid();
      const notes = Array.isArray(srcNotes[s.id]) ? srcNotes[s.id] : [];
      added.push({ ...normalize(s), id, no: ++maxNo, noteCount: notes.length });
      addedNotes[id] = notes;
    }
    for (const [id, notes] of Object.entries(addedNotes)) {
      if (notes.length > 0) await storage.set(noteKey(id), JSON.stringify(notes));
    }
    const next = [...stocks, ...added];
    await storage.set(STORAGE_KEY, JSON.stringify({ stocks: next }));
    setStocks(next);
    setNotesCache((c) => ({ ...c, ...addedNotes }));
    await importActivity(data, mode);
    return { stockCount: added.length, noteCount: countNotes(addedNotes), skipped };
  };

  const openDetail = (id, focus = null) => { sfx("tap"); setFindFocus(focus); setSelectedId(id); loadNotes(id); };

  /* 📚 横断検索用: 全銘柄の調査記録を読む(表示中のものは notesCache を優先) */
  const loadAllNotes = async () => {
    const all = await Promise.all(stocks.map(async (s) => {
      if (notesCache[s.id]) return [s.id, notesCache[s.id]];
      try {
        const res = await storage.get(noteKey(s.id));
        const arr = res && res.value ? JSON.parse(res.value) : [];
        return [s.id, Array.isArray(arr) ? arr : []];
      } catch (e) { return [s.id, []]; } // 記録が無い・壊れている銘柄は飛ばす
    }));
    return Object.fromEntries(all);
  };

  if (stocks === null) {
    return (
      <div style={{ ...pageStyle, display: "flex", justifyContent: "center", alignItems: "center", minHeight: "100vh" }}>
        <div style={{ fontFamily: "'DotGothic16', monospace", color: "#8b93b8", fontSize: 15 }}>図鑑を起動中…</div>
      </div>
    );
  }

  const selected = stocks.find((s) => s.id === selectedId) || null;
  const filtered = sortStocks(stocks.filter((s) =>
    (filterType === "all" || s.type === filterType) &&
    (filterStatus === "all" || s.status === filterStatus) &&
    (search === "" || s.name.includes(search) || String(s.code).toUpperCase().includes(search.toUpperCase()))
  ), sortKey, quotes);

  const due = dueForCheck(stocks);
  const coll = collectionOf(stocks); // 📖 コレクション図鑑の数
  const holdCount = stocks.filter((s) => s.status === "hold").length;
  const watchCount = stocks.filter((s) => s.status === "watch").length;
  const totalLv = stocks.reduce((a, s) => a + calcLevel(s), 0);
  const trainerLv = 1 + Math.floor(totalLv / 5);
  const typesSeen = new Set(stocks.map((s) => s.type)).size;
  const unlockedCount = evalAchievements(stocks).size;
  const staleCount = stocks.filter((s) => { const f = freshInfo(s); return f && f.days !== null && f.days > 90; }).length;

  // バックアップ催促: ユーザーが実際に研究した痕跡があり(初期シードだけの状態では出さない)、
  // かつ長期間バックアップしていない/未実施のとき
  const backupDays = lastBackup ? (daysSince(lastBackup) ?? 999) : null;
  const hasWorthSaving = stocks.some((s) =>
    (s.noteCount || 0) > 0 || (s.logs || []).length > 0 || s.lastResearch || s.shiny || s.status === "sold"
  );
  const backupStale = hasWorthSaving && (backupDays === null || backupDays >= 14);

  // にげるライン(損切りライン)の判定。オーナー自身が決めたルールへの到達を知らせるだけで、売買の指示はしない
  const stopLossMap = {};
  stocks.forEach((s) => { const st = stopLossStateOf(s, quotes[s.id]); if (st) stopLossMap[s.id] = st; });
  const overList = stocks.filter((s) => stopLossMap[s.id] === "over");
  const nearList = stocks.filter((s) => stopLossMap[s.id] === "near");
  // 👀 ねらいめライン(ウォッチ中の銘柄の、自分で決めた指値への接近・到達)。事実の表示のみで、売買は勧めない
  const aimMap = {};
  stocks.forEach((s) => { const a = aimStateOf(s, quotes[s.id]); if (a && a.state !== "far") aimMap[s.id] = a; });
  const aimList = stocks.filter((s) => aimMap[s.id]).sort((a, b) => (aimMap[a.id].state === "hit" ? 0 : 1) - (aimMap[b.id].state === "hit" ? 0 : 1) || aimMap[a.id].dist - aimMap[b.id].dist);
  // 📌 次に見る日・エントリー設計の期限(7日以内・過ぎたもの)
  const dueList = dueReviews(stocks, 7);
  const marginDue = dueLots(stocks, today()); // ⚖️信用の返済期限(30日以内・過ぎたもの)
  const noticeN = dueList.length + marginDue.length + (due.length ? 1 : 0) + (backupStale ? 1 : 0) + (staleCount ? 1 : 0);
  const actDays = (activity && activity.days) || {};
  const todayCount = actDays[today()] || 0;
  const streakNow = streaks(actDays).current;
  const stamps = Object.keys((activity && activity.stamps) || {}).sort();
  const wishStock = wish ? stocks.find((s) => s.id === wish.id) || null : null;
  const wishOk = stamps.includes(today()) || wishDone(wish, wishStock);
  const births = anniversaries(stocks);

  return (
    <div style={pageStyle}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DotGothic16&display=swap');
        /* 入力欄の字は16px以上(小さいとiPhoneが勝手に画面を拡大する)。見本の字だけ小さく */
        input, select, textarea:not([readonly]) { font-size: 16px !important } input::placeholder, textarea::placeholder { font-size: 13px }
        /* 見た目の小さいボタンの、押せる範囲だけを広げる */
        .kzHit { position: relative !important } .kzHit::after { content: ""; position: absolute; inset: -9px -5px }
        /* 🇺🇸米国株のドル⇄円。同じ動きを2つ用意し、押すたびに入れ替えて毎回かかるようにする */
        @keyframes kzCur1 { from{opacity:.08} to{opacity:1} } @keyframes kzCur2 { from{opacity:.08} to{opacity:1} }
        .kzCurA { animation: kzCur1 .28s ease-out } .kzCurB { animation: kzCur2 .28s ease-out }
        @keyframes kzBounce { 0%{transform:scale(1)} 30%{transform:scale(1.35) rotate(-8deg)} 60%{transform:scale(.95)} 100%{transform:scale(1)} }
        @keyframes kzRise { 0%{opacity:0; transform:translate(-50%,10px)} 20%{opacity:1} 80%{opacity:1} 100%{opacity:0; transform:translate(-50%,-14px)} }
        @keyframes kzPop { 0%{opacity:0; transform:translate(-50%,-50%) scale(.6)} 40%{opacity:1; transform:translate(-50%,-50%) scale(1.08)} 70%{transform:translate(-50%,-50%) scale(1)} 100%{opacity:0; transform:translate(-50%,-50%) scale(1)} }
        @keyframes kzHolo { 0%{background-position:0% 50%} 100%{background-position:300% 50%} }
        @keyframes kzAura { 0%,100%{transform:scale(1)} 50%{transform:scale(1.07)} }
        @keyframes kzCrownGlow { 0%,100%{filter:drop-shadow(0 0 2px rgba(255,209,102,.45))} 50%{filter:drop-shadow(0 0 6px rgba(255,209,102,.95)) drop-shadow(0 0 10px rgba(255,190,60,.45))} }
        @keyframes kzCrownShine { 0%{transform:translateX(-10px)} 55%,100%{transform:translateX(12px)} }
        @keyframes kzHop { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-7px)} }
        @keyframes kzShiny { 0%,100%{ filter: drop-shadow(0 0 3px #f0abfc) } 50%{ filter: drop-shadow(0 0 8px #ffffff) drop-shadow(0 0 14px #f0abfc) } }
        @keyframes kzSpin { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }
        @keyframes kzShake { 0%,100%{transform:translate(0,0)} 20%{transform:translate(-7px,3px)} 40%{transform:translate(6px,-4px)} 60%{transform:translate(-5px,-2px)} 80%{transform:translate(4px,3px)} }
        @keyframes kzHazard { from{background-position:0 0} to{background-position:31px 31px} }

        /* ---- ポケポケ風のカード演出 ----
           傾き(--tx/--ty)とホロの位置(--hp)、光沢の中心(--gx/--gy)は lib/cardfx.js が書き込む。
           ⚠ kzCard3d に overflow/filter/opacity を付けると立体が潰れる(仕様上フラット化される) */
        .kzCard3d { transform-style: preserve-3d;
          transform: rotateX(var(--tx,0deg)) rotateY(var(--ty,0deg));
          transition: transform .28s cubic-bezier(.22,.68,.32,1); will-change: transform; }
        .kzCardFg { transform: translateZ(14px); }
        .kzCardHero { transform: translateZ(16px); }
        /* 虹の反射。スクロール・傾きで位置が動く */
        .kzHoloSheet { background: repeating-linear-gradient(112deg,
            #ff4d6d 0%, #ffb03a 9%, #ffe66d 18%, #4ade80 27%, #38bdf8 36%, #a78bfa 45%, #ff4d6d 54%);
          background-size: 320% 320%; background-position: var(--hp,50%) 50%;
          mix-blend-mode: color-dodge; filter: blur(3px);
          /* 本物の箔のように「光の当たっている所」だけ虹が出るようマスクする。
             全面に出すとカードの黒基調が飛んで別物になってしまう */
          -webkit-mask-image: radial-gradient(circle at var(--gx,50%) var(--gy,50%), #000 0%, rgba(0,0,0,.5) 34%, transparent 68%);
          mask-image: radial-gradient(circle at var(--gx,50%) var(--gy,50%), #000 0%, rgba(0,0,0,.5) 34%, transparent 68%); }
        /* 細かい干渉縞。ゆっくり流れて、止まっていてもカードが生きて見える */
        .kzHoloFine { background: repeating-linear-gradient(68deg,
            rgba(255,255,255,.10) 0 2px, rgba(255,255,255,0) 2px 7px);
          background-size: 220% 220%; mix-blend-mode: overlay; opacity: .32;
          animation: kzHoloDrift 9s linear infinite; }
        /* タイプごとの箔の模様(2026-11)。kzHoloFine の縞をタイプらしい柄に差し替える(ST4以上) */
        .kzHoloT-cosmo  { background-image: radial-gradient(circle, rgba(255,255,255,.34) 0 1.1px, transparent 1.7px), radial-gradient(circle, rgba(255,255,255,.2) 0 .8px, transparent 1.3px); background-size: 19px 19px, 11px 13px; }
        .kzHoloT-metal  { background-image: repeating-linear-gradient(45deg, rgba(255,255,255,.13) 0 1.5px, transparent 1.5px 7px), repeating-linear-gradient(-45deg, rgba(255,255,255,.13) 0 1.5px, transparent 1.5px 7px); background-size: auto; }
        .kzHoloT-spark  { background-image: linear-gradient(135deg, rgba(255,255,255,.2) 25%, transparent 25%), linear-gradient(225deg, rgba(255,255,255,.2) 25%, transparent 25%); background-size: 14px 14px; }
        .kzHoloT-build  { background-image: linear-gradient(rgba(255,255,255,.16) 1.5px, transparent 1.5px), linear-gradient(90deg, rgba(255,255,255,.16) 1.5px, transparent 1.5px); background-size: 18px 9px, 18px 18px; }
        .kzHoloT-play   { background-image: radial-gradient(circle, rgba(255,255,255,.2) 0 3.2px, transparent 3.8px); background-size: 16px 16px; }
        .kzHoloT-drive  { background-image: repeating-linear-gradient(0deg, rgba(255,255,255,.17) 0 1.5px, transparent 1.5px 6px, rgba(255,255,255,.08) 6px 7px, transparent 7px 15px); background-size: auto; }
        .kzHoloT-life   { background-image: radial-gradient(ellipse 60% 100% at 50% 0%, rgba(255,255,255,.2) 0 55%, transparent 60%); background-size: 16px 12px; }
        .kzHoloT-tech   { background-image: linear-gradient(rgba(255,255,255,.14) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.14) 1px, transparent 1px), radial-gradient(circle, rgba(255,255,255,.3) 0 1.4px, transparent 2px); background-size: 12px 12px, 12px 12px, 24px 24px; }
        .kzHoloT-money  { background-image: radial-gradient(circle, transparent 0 3px, rgba(255,255,255,.22) 3px 4.4px, transparent 5px); background-size: 15px 15px; }
        .kzHoloT-market { background-image: linear-gradient(45deg, rgba(255,255,255,.15) 25%, transparent 25% 75%, rgba(255,255,255,.15) 75%), linear-gradient(45deg, rgba(255,255,255,.15) 25%, transparent 25% 75%, rgba(255,255,255,.15) 75%); background-size: 16px 16px; background-position: 0 0, 8px 8px; }
        .kzHoloT-basket { background-image: repeating-linear-gradient(0deg, rgba(255,255,255,.15) 0 2px, transparent 2px 8px), repeating-linear-gradient(90deg, rgba(255,255,255,.08) 0 4px, transparent 4px 8px); background-size: auto; }
        @keyframes kzHoloDrift { from{background-position:0% 0%} to{background-position:220% 220%} }
        /* 走査光。ステージ2から出す。出だしは銘柄ごとにずらす(DexCard側のanimationDelay) */
        .kzHoloBeam { background: linear-gradient(105deg,
            rgba(255,255,255,0) 40%, rgba(255,255,255,.42) 50%, rgba(255,255,255,0) 60%);
          background-size: 260% 100%; mix-blend-mode: overlay;
          animation: kzBeam 5.5s ease-in-out infinite; }
        @keyframes kzBeam { 0%{background-position:180% 0; opacity:0} 14%{opacity:.6} 55%{background-position:-60% 0; opacity:0} 100%{background-position:-60% 0; opacity:0} }
        /* 光沢。斜めの光の帯が --hp に沿って流れる(スクロール・指・傾きで動く)＋
           光の当たっている一点の照り返し(--gx/--gy)。ステージ2はこれだけで、虹は出ない */
        .kzGlare { background:
            linear-gradient(107deg, rgba(255,255,255,0) 30%, rgba(255,255,255,.14) 41%,
              rgba(255,255,255,.62) 50%, rgba(255,255,255,.14) 59%, rgba(255,255,255,0) 70%),
            radial-gradient(circle at var(--gx,50%) var(--gy,50%),
              rgba(255,255,255,.34) 0%, rgba(255,255,255,.08) 24%, rgba(255,255,255,0) 55%);
          background-size: 260% 100%, 100% 100%;
          background-position: var(--hp,50%) 0, 0 0;
          background-repeat: no-repeat;
          mix-blend-mode: overlay; transform: translateZ(24px); }

        /* ---- デンセツ(UR)だけの特別演出 ----
           5種のうち1つが証券コードから決まる(=見るたびに変わらない。不変条件1/6)。
           どれも「枠の中」で光るので、カードの外形や文字は邪魔しない */
        /* 角丸で切り抜くのはこの層の中だけ。⚠ 親の .kzCard3d には絶対に overflow を付けないこと */
        .kzUr { mix-blend-mode: screen; overflow: hidden; }
        /* ① きらめき: 光の粒が散ってまたたく。2組を別々の間隔で明滅させると
           「一斉に点滅」ではなく「あちこちが順にきらめく」ように見える */
        .kzUr-spangle, .kzUr-spangle::before {
          animation: kzUrSpangle 2.4s ease-in-out infinite; }
        .kzUr-spangle { background:
            radial-gradient(circle at 18% 22%, #fff 0 1.4px, rgba(255,255,255,.35) 2.6px, transparent 4.5px),
            radial-gradient(circle at 74% 15%, #ffe9b0 0 1.6px, rgba(255,233,176,.3) 3px, transparent 5px),
            radial-gradient(circle at 42% 57%, #fff 0 1.2px, rgba(255,255,255,.3) 2.4px, transparent 4px),
            radial-gradient(circle at 88% 64%, #cfe6ff 0 1.5px, rgba(207,230,255,.3) 2.8px, transparent 4.6px),
            radial-gradient(circle at 27% 86%, #fff 0 1.4px, rgba(255,255,255,.3) 2.6px, transparent 4.4px);
          background-repeat: no-repeat; }
        .kzUr-spangle::before { content:""; position:absolute; inset:0; animation-delay: 1.2s; background:
            radial-gradient(circle at 61% 36%, #ffe0a0 0 1.5px, rgba(255,224,160,.3) 2.8px, transparent 4.6px),
            radial-gradient(circle at 8% 61%, #fff 0 1.3px, rgba(255,255,255,.3) 2.5px, transparent 4.2px),
            radial-gradient(circle at 54% 91%, #dff0ff 0 1.4px, rgba(223,240,255,.3) 2.6px, transparent 4.4px),
            radial-gradient(circle at 92% 33%, #fff 0 1.2px, rgba(255,255,255,.3) 2.4px, transparent 4px),
            radial-gradient(circle at 34% 12%, #ffe9b0 0 1.3px, rgba(255,233,176,.3) 2.5px, transparent 4.2px);
          background-repeat: no-repeat; }
        @keyframes kzUrSpangle { 0%,100%{ opacity:.15 } 50%{ opacity:1 } }
        /* ② おき火: ふちから熱がにじんで、ゆっくり息をする。
           まん中は暗いままにしておく(全面を染めるとクリーチャーが見えなくなる) */
        .kzUr-ember { background:
            radial-gradient(130% 46% at 50% 104%, rgba(255,138,60,.7) 0%, rgba(255,80,40,.2) 42%, transparent 72%),
            radial-gradient(130% 34% at 50% -4%, rgba(255,190,90,.4) 0%, transparent 70%);
          animation: kzUrEmber 3.4s ease-in-out infinite; }
        @keyframes kzUrEmber { 0%,100%{ opacity:.42 } 50%{ opacity:1 } }
        /* ③ オーロラ: 色のもやが奥でゆっくり渦を巻く。
           回すのは ::before 側。層そのものを回すとカードの外へはみ出す */
        .kzUr-aurora::before { content:""; position:absolute; inset:-45%;
          background: conic-gradient(from 0deg,
            rgba(96,165,250,.6), rgba(167,139,250,.55), rgba(240,171,252,.5),
            rgba(45,212,191,.55), rgba(96,165,250,.6));
          filter: blur(14px); animation: kzUrAurora 15s linear infinite; }
        @keyframes kzUrAurora { from{ transform: rotate(0deg) } to{ transform: rotate(360deg) } }
        /* ④ 虹のふち: 縁だけを虹が一周する(枠だけを光らせるのは mask-composite) */
        .kzUr-prism::before { content:""; position:absolute; inset:0; border-radius:inherit; padding:3px;
          background: conic-gradient(from 0deg,
            #ff4d6d, #ffb03a, #ffe66d, #4ade80, #38bdf8, #a78bfa, #ff4d6d);
          -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
          -webkit-mask-composite: xor; mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
          mask-composite: exclude; animation: kzUrPrism 4.5s linear infinite; }
        /* ⚠ にじみ(drop-shadow)もキーフレーム側に書くこと。
           静的な filter を別に置くとアニメの filter に上書きされて消える */
        @keyframes kzUrPrism {
          from{ filter: hue-rotate(0deg) drop-shadow(0 0 4px rgba(255,255,255,.45)) }
          to{ filter: hue-rotate(360deg) drop-shadow(0 0 4px rgba(255,255,255,.45)) } }
        /* ⑤ 光条: 細い光の筋が何本か斜めに流れる */
        .kzUr-rays { background: repeating-linear-gradient(58deg,
            rgba(255,255,255,0) 0 34px, rgba(255,255,255,.5) 34px 36px,
            rgba(255,255,255,0) 36px 52px, rgba(255,255,255,.28) 52px 53px, rgba(255,255,255,0) 53px 96px);
          background-size: 300% 100%; filter: blur(.6px);
          animation: kzUrRays 6s linear infinite; }
        @keyframes kzUrRays { from{ background-position: 140% 0; opacity:.25 } 45%{ opacity:.85 } to{ background-position: -60% 0; opacity:.25 } }
        /* ✦のまたたき(オーラ進化・色違い)。sprites.jsが返した座標に重ねる */
        /* ---- クリーチャーの生きている動き(ui.jsx の Creature live) ----
           足元(下辺の中央)を軸に動かす。しぐさは研究の鮮度で変わる */
        /* 進化の演出: ため(ふるえながら白く光る)→あらわれる */
        @keyframes kzEvoBox { 0%{opacity:0; transform:scale(.7)} 7%{opacity:1; transform:scale(1.04)} 12%{transform:scale(1)} 90%{opacity:1; transform:scale(1)} 100%{opacity:0; transform:scale(1)} }
        @keyframes kzStageIn { 0%{opacity:0} 100%{opacity:1} }
        @keyframes kzStageRise { 0%{opacity:0; transform:translateY(14px)} 100%{opacity:1; transform:none} }
        .kzEvoSlam { animation: kzEvoSlam .42s cubic-bezier(.2,1.5,.4,1); }
        @keyframes kzEvoSlam { 0%{opacity:0; transform:scale(2.6)} 60%{opacity:1; transform:scale(.94)} 100%{transform:scale(1)} }
        .kzEvoSay { animation: kzEvoSay .22s ease-out; }
        @keyframes kzEvoSay { 0%{opacity:0; transform:scale(1.25)} 100%{opacity:1; transform:scale(1)} }
        .kzEvoReveal { animation: kzEvoReveal .5s ease-out; }
        @keyframes kzEvoReveal { 0%{filter:brightness(8) saturate(0); transform:scale(1.12)} 100%{filter:brightness(1); transform:scale(1)} }
        .kzFlipIn { animation: kzFlipIn .38s ease-out; transform-origin: 50% 50%; }
        @keyframes kzFlipIn { 0%{ transform: perspective(700px) rotateY(88deg); opacity: 0 } 100%{ transform: perspective(700px) rotateY(0); opacity: 1 } }
        .kzCr { transform-origin: 50% 100%; transform-box: fill-box; }
        .kzCr0 { animation: kzCrHop 1.9s ease-in-out infinite; }
        .kzCr0.kzCrHappy { animation-duration: 1.1s; }
        .kzCr1 { animation: kzCrStep 2.8s ease-in-out infinite; }
        .kzCr2 { animation: kzCrBreath 4.6s ease-in-out infinite; }
        .kzCr3 { animation: kzCrSleep 5.2s ease-in-out infinite; }
        @keyframes kzCrHop { 0%,46%,100%{transform:translateY(0) scale(1,1)} 52%{transform:translateY(0) scale(1.05,.93)} 62%{transform:translateY(-11%) scale(.97,1.04)} 72%{transform:translateY(0) scale(1.04,.95)} 80%{transform:translateY(-4%) scale(1,1)} 88%{transform:translateY(0) scale(1,1)} }
        @keyframes kzCrStep { 0%,100%{transform:translateX(0) rotate(0) scale(1,1)} 20%{transform:translateX(-4%) rotate(-3deg) scale(1,.98)} 40%{transform:translateX(0) rotate(0) scale(1.01,1)} 60%{transform:translateX(4%) rotate(3deg) scale(1,.98)} 80%{transform:translateX(0) rotate(0) scale(1.01,1)} }
        @keyframes kzCrBreath { 0%,100%{transform:scale(1,1)} 50%{transform:scale(1.025,.965)} }
        @keyframes kzCrSleep { 0%,100%{transform:scale(1.02,.95)} 50%{transform:scale(1.05,.91)} }
        .kzCrBlink { opacity: 0; animation: kzCrBlink 4.4s steps(1) infinite; }
        @keyframes kzCrBlink { 0%,91%{opacity:0} 92%,95%{opacity:1} 96%,100%{opacity:0} }
        .kzCrZzz { animation: kzCrZzz 2.6s ease-out infinite; }
        @keyframes kzCrZzz { 0%{opacity:0; transform:translate(0,4px) scale(.7)} 25%{opacity:1} 100%{opacity:0; transform:translate(6px,-12px) scale(1.25)} }
        .kzCrNote { animation: kzCrNote 1.6s ease-in-out infinite; }
        /* 進化演出の なごり(2026-11): ほとんどの時間は何もせず、ときどきだけ出る=さりげなく */
        /* かざり「まわるほし」: 横と縦の往復を1/4周期ずらす=だ円を回る。奥の半周は体の後ろへ */
        .kzOrbX { animation: kzOrbX 2.4s ease-in-out infinite alternate, kzOrbZ 4.8s steps(1, end) infinite; }
        @keyframes kzOrbX { from{transform:translateX(var(--R))} to{transform:translateX(calc(var(--R) * -1))} }
        @keyframes kzOrbZ { 0%{z-index:2} 50%,100%{z-index:0} }
        .kzOrbY { animation: kzOrbY 2.4s ease-in-out infinite alternate; }
        @keyframes kzOrbY { from{transform:translateY(calc(var(--r) * -1)) scale(.8)} to{transform:translateY(var(--r)) scale(1.1)} }
        .kzTrStar { animation: kzTrStar 4.5s linear infinite; opacity: 0; transform-origin: left center; }
        @keyframes kzTrStar { 0%,62%{opacity:0; transform:translate(0,0) rotate(-28deg)} 66%{opacity:1} 86%{opacity:1} 96%,100%{opacity:0; transform:translate(-230%,260%) rotate(-28deg)} }
        .kzTrPetal { animation: kzTrPetal 5s linear infinite; opacity: 0; }
        @keyframes kzTrPetal { 0%{opacity:0; transform:translate(0,0) rotate(0)} 8%{opacity:1} 30%{transform:translate(9px, calc(var(--fall) * .3)) rotate(110deg)} 60%{opacity:1; transform:translate(-7px, calc(var(--fall) * .65)) rotate(230deg)} 90%,100%{opacity:0; transform:translate(6px, var(--fall)) rotate(360deg)} }
        .kzTrBubble { animation: kzTrBubble 4.4s ease-out infinite; opacity: 0; }
        @keyframes kzTrBubble { 0%{opacity:0; transform:translate(0,0) scale(.4)} 10%{opacity:1} 50%{transform:translate(6px, calc(var(--rise) * -.5)) scale(1)} 85%{opacity:1} 92%{opacity:.9; transform:translate(-3px, calc(var(--rise) * -.95)) scale(1.25)} 96%,100%{opacity:0; transform:translate(-3px, calc(var(--rise) * -1)) scale(1.6)} }
        .kzTrGlint { animation: kzTrGlint 3.2s ease-in-out infinite; opacity: 0; }
        @keyframes kzTrGlint { 0%,55%,100%{opacity:0; transform:scale(.2) rotate(0)} 75%{opacity:1; transform:scale(1.15) rotate(45deg)} 90%{opacity:.4; transform:scale(.6) rotate(80deg)} }
        /* いなずま: ぎざぎざの稲妻が左右にパッと2回ひらめく。同じ周期で体もいっしゅん明るくなる */
        .kzTrBolt { animation: kzTrBolt 3.6s steps(1, end) infinite; opacity: 0; transform: rotate(var(--r, 0deg)); }
        @keyframes kzTrBolt { 0%,78%{opacity:0} 80%{opacity:1} 84%{opacity:0} 87%{opacity:1} 95%,100%{opacity:0} }
        .kzTrZap { animation: kzTrZap 3.6s steps(1, end) infinite; }
        @keyframes kzTrZap { 0%,78%,84%,95%,100%{filter:none} 80%,87%{filter:brightness(1.35) drop-shadow(0 0 4px #fde047)} }
        .kzTrBurst { animation: kzTrBurst 4.2s ease-out infinite; opacity: 0; }
        @keyframes kzTrBurst { 0%,58%{opacity:0; transform:scale(.1)} 62%{opacity:1} 78%{opacity:1; transform:scale(1)} 90%,100%{opacity:0; transform:scale(1.12) translateY(6%)} }
        .kzTrFly { animation: kzTrFly 8s linear infinite; opacity: 0; }
        @keyframes kzTrFly { 0%,55%{opacity:0; transform:translate(70%,18%)} 60%{opacity:1} 70%{transform:translate(20%,-10%)} 82%{transform:translate(-30%,12%)} 92%{opacity:1} 97%,100%{opacity:0; transform:translate(-85%,-6%)} }
        .kzTrPop { animation: kzTrPop 3.8s ease-in-out infinite; opacity: 0; }
        @keyframes kzTrPop { 0%,50%{opacity:0; transform:translate(0,0) scale(.4)} 54%{opacity:1} 68%{transform:translate(calc(var(--dx) * .5), calc(var(--rise) * -1)) scale(1)} 84%{opacity:1; transform:translate(var(--dx), 0) scale(1)} 90%,100%{opacity:0; transform:translate(var(--dx), 0) scale(1)} }
        .kzTrWave { animation: kzTrWave 3.4s ease-in-out infinite; }
        @keyframes kzTrWave { 0%,100%{transform:translateX(-5%); opacity:.55} 50%{transform:translateX(5%); opacity:.95} }
        .kzTrRainbow { animation: kzTrRainbow 9s ease-in-out infinite; opacity: 0; }
        @keyframes kzTrRainbow { 0%,70%{opacity:0; transform:translateY(6%) scale(.92)} 78%{opacity:.8; transform:none} 90%{opacity:.8; transform:none} 98%,100%{opacity:0; transform:translateY(-3%) scale(1.03)} }
        .kzTrGold { animation: kzTrGold 3.2s ease-in-out infinite; }
        @keyframes kzTrGold { 0%,100%{filter:drop-shadow(0 0 2px #ffd166cc)} 50%{filter:drop-shadow(0 0 6px #ffd166) drop-shadow(0 0 2px #fff7d6)} }
        @keyframes kzCrNote { 0%,100%{opacity:.2; transform:translateY(2px) rotate(-10deg)} 50%{opacity:1; transform:translateY(-6px) rotate(12deg)} }
        .kzGlint, .kzGlintGlow { transform-origin: 0px 0px; animation-name: kzGlint;
          animation-iteration-count: infinite; animation-timing-function: ease-in-out; }
        .kzGlintGlow { opacity: .55; filter: blur(1.1px); animation-name: kzGlintGlow; }
        @keyframes kzGlint { 0%,100%{ transform: scale(.28) rotate(0deg); opacity:.35 } 50%{ transform: scale(1) rotate(45deg); opacity:1 } }
        @keyframes kzGlintGlow { 0%,100%{ transform: scale(.5) rotate(0deg); opacity:.18 } 50%{ transform: scale(1.55) rotate(45deg); opacity:.65 } }

        /* 重さ対策(2026-12・オーナー指摘「重くなって真っ暗になる」): 画面外の図鑑カード(cardfx.js が kzOff を付ける)と、
           詳細などを開いているあいだの裏のカードは、アニメを止める。画面外は重い装飾の層も外す */
        .kzOff, .kzOff * { animation: none !important; }
        /* ⚠ content-visibility は使わない: 画面外の高さが仮の値(280px)になり、今日タブの行(約120px)などが
           出入りするたびに伸び縮みして、iPhoneで画面が上下にブレ続けた(2026-12・オーナー指摘)。
           代わりに、位置や高さに関わらない重ね物の層だけを外してメモリを空ける */
        .kzOff .kzHoloSheet, .kzOff .kzHoloFine, .kzOff .kzHoloBeam, .kzOff .kzGlare, .kzOff .kzUr { display: none; }
        .kzOff .kzCard3d { will-change: auto; transform: none; transform-style: flat; transition: none; }
        .kzOff .kzCardFg, .kzOff .kzCardHero { transform: none; }
        .kzLocked .kzCardRoot, .kzLocked .kzCardRoot * { animation-play-state: paused !important; }
        .kzFindHit { animation: kzFindHit 4s ease-out; border-radius: 6px; }
        @keyframes kzFindHit { 0%,55%{ background: #ffd16633; box-shadow: 0 0 0 4px #ffd16633, inset 3px 0 0 #ffd166 } 100%{ background: transparent; box-shadow: 0 0 0 4px transparent } }
        /* 🎓 アルバムの台紙(黒っぽい厚紙に細かい繊維の点) */
        .kzAlbumPage { background: radial-gradient(circle at 20% 30%, rgba(255,240,220,.05) 0 .7px, transparent 1px) 0 0/7px 7px,
          radial-gradient(circle at 70% 60%, rgba(0,0,0,.22) 0 .8px, transparent 1.1px) 0 0/9px 9px, linear-gradient(160deg, #332a3a 0%, #231d2c 60%, #1c1724 100%);
          box-shadow: inset 0 0 0 5px rgba(255,235,205,.045), inset 0 0 30px rgba(0,0,0,.35); }
        .kzScene { image-rendering: pixelated; }
        .kzTopBtn { -webkit-tap-highlight-color: transparent; font-family: inherit; }
        .kzTopBtn:active { transform: scale(.94); }
        /* ---- ガラス調のパネル(数値のまとめ等)。HD-2D試作と同じ質感 ---- */
        .kzGlassPanel { border-radius: 12px; background: linear-gradient(180deg, rgba(255,255,255,.05), rgba(255,255,255,.015));
          border: 1px solid rgba(255,255,255,.09); box-shadow: inset 0 1px 0 rgba(255,255,255,.06), 0 8px 24px rgba(0,0,0,.28);
          backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }
        /* ---- 株価チャートの器(ガラス調のパネル) ----
           ⚠ 横paddingを付けないこと。SVGはこの箱の clientWidth ちょうどで描く */
        .kzChartGlass { position: relative; border-radius: 12px; padding: 4px 0 0;
          background: linear-gradient(180deg, rgba(255,255,255,.045), rgba(255,255,255,.01)),
            radial-gradient(120% 90% at 50% 0%, color-mix(in srgb, var(--kzChartCol,#8b93b8) 12%, transparent), transparent 70%);
          border: 1px solid rgba(255,255,255,.08);
          box-shadow: inset 0 1px 0 rgba(255,255,255,.06), 0 10px 30px rgba(0,0,0,.35); }
        .kzChartPulse { transform-box: fill-box; transform-origin: center; animation: kzChartPulse 2.2s ease-out infinite; }
        @keyframes kzChartPulse { 0%{ transform: scale(.6); opacity:.9 } 100%{ transform: scale(1.9); opacity:0 } }

        /* ---- 押し込めるボタン ----
           土台の影(kzBtnShadow)で浮かせ、押すと沈む。選択中(kzBtnOn)は沈んだ姿勢で固定し、
           内側に影を入れて「押し込まれている」と分かるようにする。
           ⚠ ブラウザ既定の見た目を消す all:unset は必ず【このCSS側】で行うこと。
             インラインstyleに all:unset を書くと、インラインのほうが強いので
             ここの box-shadow / transform / :active が全部消える(実際に踏んだ) */
        .kzBtn { all: unset; box-sizing: border-box; cursor: pointer; position: relative;
          display: inline-flex; align-items: center; justify-content: center; text-align: center;
          box-shadow: 0 3px 0 var(--kzBtnShadow, #00000066), 0 4px 8px rgba(0,0,0,.32);
          transform: translateY(0); transition: transform .09s ease, box-shadow .09s ease, background .15s ease; }
        .kzBtn:active { transform: translateY(3px); box-shadow: 0 0 0 var(--kzBtnShadow, #00000066), 0 1px 3px rgba(0,0,0,.3); }
        .kzBtnOn { transform: translateY(3px);
          box-shadow: 0 0 0 var(--kzBtnShadow, #00000066), inset 0 2px 7px rgba(0,0,0,.55), inset 0 -1px 0 rgba(255,255,255,.06); }
        .kzBtnOn:active { transform: translateY(3px); }
        .kzChip { box-shadow: 0 2px 0 var(--kzBtnShadow, #00000066); }
        .kzChip:active { transform: translateY(2px); box-shadow: 0 0 0 var(--kzBtnShadow, #00000066); }
        .kzChip.kzBtnOn { transform: translateY(2px); box-shadow: 0 0 0 var(--kzBtnShadow,#00000066), inset 0 2px 5px rgba(0,0,0,.5); }

        /* ---- 説明欄の枠を走る光(詳細画面) ----
           研究レベル由来のレアリティで強さが変わる。位置(--hp)はスクロール連動 */
        .kzSecFx { position: relative; }
        /* 部品(つぎの一手・決算日・売買の記録)は自前の枠に下余白を持つので、包んだ枠の中では0に(光る枠と中の枠をぴったり重ねる) */
        .kzSecWrap > div:only-child { margin-bottom: 0 !important; }
        .kzSecWrap:empty { display: none; }
        .kzSecFx::before { content:""; position:absolute; inset:-1px; border-radius:inherit; pointer-events:none;
          padding:1.5px; background: linear-gradient(100deg,
            transparent 38%, var(--kzSecCol,#8b93b8) 47%, #ffffff 50%, var(--kzSecCol,#8b93b8) 53%, transparent 62%);
          background-size: 300% 100%; background-position: var(--hp,50%) 0;
          -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
          -webkit-mask-composite: xor; mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
          mask-composite: exclude; opacity: 0; }
        .kzSecFx2::before { opacity: .30; }
        .kzSecFx3::before { opacity: .48; }
        .kzSecFx4::before { opacity: .68; }
        .kzSecFx5::before { opacity: .90; filter: drop-shadow(0 0 5px var(--kzSecCol,#ffd166)); }
        /* ステージ5は内側にも淡い光をまとう */
        .kzSecFx5 { box-shadow: inset 0 0 22px rgba(255,209,102,.09); }
        .kz-shake { animation: kzShake .55s ease; }
        @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
        ::placeholder { color: #4a5170; }
      `}</style>

      {/* パーティクルの受け皿(紙吹雪・星・フラッシュ) */}
      <FxLayer />

      {/* ゲット・卒業などの汎用フラッシュ演出 */}
      {getFlash && (
        <div style={{ position: "fixed", top: "40%", left: "50%", transform: "translate(-50%,-50%)", zIndex: 100, background: "#0e1122", border: "2px solid #ffd166", borderRadius: 18, padding: "18px 28px", textAlign: "center", boxShadow: "0 0 40px rgba(255,209,102,.4)", animation: "kzPop 2.4s ease forwards", pointerEvents: "none" }}>
          <div style={{ fontSize: 34 }}>{getFlash.icon}</div>
          <div style={{ fontFamily: "'DotGothic16', monospace", color: "#ffd166", fontSize: 16, marginTop: 4, whiteSpace: "pre-line" }}>{getFlash.text}</div>
        </div>
      )}

      {/* 進化セレモニー(演出ガチャ) */}
      {evoFlash && <EvoCeremony evo={evoFlash} onDone={() => setEvoFlash(null)} />}
      {/* 色違いセレモニー(進化と重なった場合は進化のあとに表示) */}
      {shinyFlash && !evoFlash && <ShinyCeremony stock={shinyFlash} onDone={() => setShinyFlash(null)} />}
      {specialFlash && !evoFlash && <SpecialCeremony stock={specialFlash} onDone={() => setSpecialFlash(null)} />}

      <div style={{ maxWidth: 860, margin: "0 auto", padding: "10px 12px calc(env(safe-area-inset-bottom, 0px) + 90px)" }}>
        {/* ヘッダー(2026-12: 図鑑のカードがすぐ見えるよう、題名と研究の数字だけの2行にした。
            資産・お知らせ・あしあとは下の小さな枠で、押すと開く) */}
        <div style={{ background: "linear-gradient(135deg, #1a1040 0%, #0e1122 70%)", border: "1.5px solid #3b4470", borderRadius: 18, padding: "10px 12px", marginBottom: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ flex: 1, minWidth: 0, fontFamily: "'DotGothic16', monospace", fontSize: 18, color: "#f2f4ff", letterSpacing: 1, whiteSpace: "nowrap" }}>
              📕 銘柄図鑑 <span style={{ color: "#ffd166", fontSize: 15 }}>KABU DEX</span>
            </span>
          <PressButton
            color="#c084fc" active={tilt} title={tilt ? "端末の傾きでカードが動きます" : "端末を傾けるとカードが動くようにする"}
            onClick={async () => { if (!tiltSupported()) return; if (tilt) disableTilt(); else { const ok = await enableTilt(); if (!ok) setTilt(false); } }}
            style={{ width: 36, height: 30, padding: 0, flexShrink: 0, fontSize: 13, opacity: tiltSupported() ? 1 : 0.35 }}>
            📱
          </PressButton>
          <PressButton
            color="#60a5fa" active={soundOn} title={soundOn ? "効果音オン" : "効果音オフ"}
            onClick={() => { const next = !soundOn; setSoundOn(next); setSoundEnabled(next); if (next) sfx("sparkle"); window.dispatchEvent(new Event("kz-sound")); }}
            style={{ width: 36, height: 30, padding: 0, flexShrink: 0, fontSize: 13 }}>
            {soundOn ? "🔊" : "🔇"}
          </PressButton>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "4px 10px", flexWrap: "wrap", marginTop: 7, fontFamily: "'DotGothic16', monospace", fontSize: 12 }}>
            {/* 称号(実績バッジの数で上がる遊びの指標)。タップで実績へ */}
            <button onClick={() => setPanel("badges")} style={{ all: "unset", cursor: "pointer", fontSize: 12, color: "#ffd166", border: "1px solid #ffd16655", borderRadius: 999, padding: "1px 9px", background: "#ffd1660f" }}>🎖 {titleOf(unlockedCount).name}</button>
            <span style={{ color: "#ffd166" }} title="トレーナーLv"><span style={{ color: "#8088ad" }}>トレーナー</span>Lv{trainerLv}</span>
            <span title="保有" style={{ color: "#4ade80" }}>⭐{holdCount}</span>
            <span title="ウォッチ中" style={{ color: "#60a5fa" }}>👀{watchCount}</span>
            {/* 🔍 コレクション図鑑。タップで一覧へ */}
            <button onClick={() => setPanel("species")} aria-label="コレクション図鑑" className="kzHit" style={{ all: "unset", cursor: "pointer", color: "#5eead4" }}>📖{coll.got}/{coll.total}<span style={{ color: "#8088ad" }}> ›</span></button>
            {syncSt.on && (
              <span onClick={() => setPanel("data")} style={{ cursor: "pointer", fontSize: 12, color: syncSt.phase === "error" || syncSt.phase === "login" ? "#fca5a5" : "#7dd3fc" }}>
                {syncSt.phase === "syncing" ? "☁️…" : syncSt.phase === "login" ? "☁️要ログイン" : syncSt.phase === "error" ? "☁️エラー" : "☁️✓"}
              </span>
            )}
            {saveState && <span style={{ fontSize: 12, color: "#8b93b8" }}>{saveState}</span>}
          </div>
        </div>
        {view === "dex" && <PortfolioSummary stocks={stocks} quotes={quotes} fund={fund.sum} onOpenTotal={() => goSeg("all")} onOpenFund={() => goSeg("fund")} onOpen={() => goSeg("stock")} onOpenToday={() => { setView("today"); window.scrollTo({ top: 0 }); }} />}

        {/* 図鑑以外のタブでは1行に縮める(2026-12・オーナー承認)。押すと、図鑑と同じ表示が開く。タブを替えるとまた1行に */}
        {view !== "dex" && (overList.length > 0 || nearList.length > 0 || aimList.length > 0) && (
          <button data-alert-line aria-expanded={alertOpen === view} onClick={() => setAlertOpen(alertOpen === view ? null : view)}
            style={{ all: "unset", cursor: "pointer", boxSizing: "border-box", width: "100%", display: "flex", alignItems: "center", gap: 12, whiteSpace: "nowrap", marginBottom: 10, padding: "7px 12px", borderRadius: 10, fontSize: 12, fontWeight: 700, background: overList.length ? "#2a1414" : nearList.length ? "#2e230e" : "#0d2522", border: `1.5px solid ${overList.length ? "#f87171" : nearList.length ? "#fbbf2466" : `${AIM_COLOR}66`}` }}>
            {overList.length > 0 ? <span style={{ color: "#fecaca" }}>🚨 ライン超過 {overList.length}件</span> : nearList.length > 0 && <span style={{ color: "#fcd34d" }}>⚠️ ラインが近い {nearList.length}件</span>}
            {aimList.length > 0 && <span style={{ color: AIM_COLOR }}>👀 ねらいめ {aimList.length}件</span>}
            <span style={{ marginLeft: "auto", color: "#8b93b8" }}>{alertOpen === view ? "▲" : "▼"}</span>
          </button>
        )}
        {(view === "dex" || alertOpen === view) && (<>
        {/* にげるライン超過の警告(常時表示。自分で決めたラインへの到達を知らせる) */}
        {overList.length > 0 && (
          <div style={{
            display: "flex", alignItems: "center", gap: 10, marginBottom: 12, borderRadius: 14,
            padding: "10px 14px", border: "2px solid #f87171", position: "relative", overflow: "hidden",
            background: "#2a1414",
          }}>
            <div style={{
              position: "absolute", inset: 0, pointerEvents: "none",
              background: "repeating-linear-gradient(45deg, rgba(251,146,60,.22) 0 11px, rgba(0,0,0,.30) 11px 22px)",
              backgroundSize: "31px 31px", animation: "kzHazard 1.6s linear infinite",
            }} />
            <span style={{ fontSize: 22, zIndex: 1 }}>🚨</span>
            <span style={{ flex: 1, fontSize: 13, color: "#fecaca", lineHeight: 1.6, zIndex: 1 }}>
              <b>にげるラインを超えた銘柄が{overList.length}件あります</b>
              <span style={{ display: "block", fontSize: 12, color: "#fca5a5" }}>
                {overList.map((s) => `${s.name}（${stopLossLabelOf(s, quotes[s.id]?.currency)}）`).join("・")}
              </span>
            </span>
          </div>
        )}
        {nearList.length > 0 && overList.length === 0 && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, background: "#2e230e", border: "1.5px solid #fbbf2466", borderRadius: 14, padding: "10px 14px", marginBottom: 12 }}>
            <span style={{ fontSize: 22 }}>⚠️</span>
            <span style={{ flex: 1, fontSize: 13, color: "#fcd34d", lineHeight: 1.6 }}>
              にげるラインが近い銘柄が<b>{nearList.length}件</b>あります（{nearList.map((s) => s.name).join("・")}）
            </span>
          </div>
        )}

        {/* 👀 ねらいめライン: ウォッチ中の銘柄が、自分で決めた指値に近づいた(5%以内)/届いた。事実のみ・推奨しない */}
        {aimList.length > 0 && (
          <div style={{ background: "#0d2522", border: `1.5px solid ${AIM_COLOR}66`, borderRadius: 14, padding: "10px 14px", marginBottom: 12 }}>
            <div style={{ fontSize: 13, color: AIM_COLOR, fontWeight: 700, marginBottom: 4 }}>👀 ねらいめラインに近い・到達した銘柄</div>
            {aimList.map((s) => {
              const a = aimMap[s.id], cur = quotes[s.id] && quotes[s.id].currency;
              return (
                <button key={s.id} onClick={() => openDetail(s.id)} style={{ all: "unset", cursor: "pointer", display: "block", fontSize: 12, color: "#ccf5ee", lineHeight: 1.7 }}>
                  {a.state === "hit" ? "🎯 " : "👀 "}<b>{s.name}</b>：{aimTextOf(a, cur)}
                  <span style={{ color: "#7fb8ae", fontSize: 12 }}>（今 {fmtMoney(a.close, cur)}{a.state === "hit" && a.next ? `・次の${a.next.entry.label}まであと${a.next.dist.toFixed(1)}%` : ""}）</span>
                </button>
              );
            })}
          </div>
        )}
        {/* 断り書きは🚨👀で1つにまとめる(2026-12末・オーナー承認)。消さないこと */}
        {overList.length + nearList.length + aimList.length > 0 && (
          <div data-line-note style={{ fontSize: 10.5, color: "#8088ad", lineHeight: 1.6, margin: "-5px 4px 11px" }}>
            どれも、あなたが前もって決めたラインです。売買の推奨ではありません。株価は遅延データのため、実際の判断は必ずご自身で確認してください
          </div>
        )}
        </>)}

        {/* お知らせ と あしあと: ふだんは1行。押すと下に開く。🚨にげるラインと👀ねらいめラインは、上にいつも出す(オーナー指定) */}
        {view === "dex" && (
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8, marginBottom: 8 }}>
            {[["notice", noticeN ? `🔔 お知らせ ${noticeN}件` : "🔔 お知らせなし", noticeN ? "#fcd34d" : "#8b93b8"],
              ["heat", `${births.length ? "🎂" : wishOk ? "💮" : "🎯"} 今日の研究 ${todayCount}回${streakNow > 1 ? `・🔥${streakNow}日` : ""}`, todayCount ? "#4ade80" : "#8b93b8"]].map(([k, label, c]) => (
              <button key={k} aria-expanded={topOpen === k} onClick={() => setTopOpen(topOpen === k ? null : k)} style={{ all: "unset", cursor: "pointer", boxSizing: "border-box", display: "flex", justifyContent: "space-between", gap: 4, border: `1.5px solid ${topOpen === k ? c : "#252b48"}`, background: "#0e1122", borderRadius: 10, padding: "8px 11px", fontSize: 12, color: c, fontWeight: 700, whiteSpace: "nowrap" }}>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{label}</span><span style={{ color: "#8088ad" }}>{topOpen === k ? "▲" : "▼"}</span>
              </button>
            ))}
          </div>
        )}
        {view === "dex" && topOpen === "heat" && <WishCard wish={wish} stock={wishStock} done={wishOk} stamps={stamps} births={births} onOpen={openDetail} onCheck={() => setPanel("check")} />}
        {view === "dex" && topOpen === "heat" && activity && <Heatmap activity={activity} />}
        {view === "dex" && topOpen === "notice" && (<>
          {staleCount > 0 && <div style={{ background: "#0e1122", border: "1.5px solid #2a3050", borderRadius: 14, padding: "9px 14px", marginBottom: 12, fontSize: 12, color: "#fca5a5" }}>🥀 90日以上調査していない銘柄が{staleCount}件あります（記録が風化中）</div>}
        {/* 📌 次に見る日(🧭つぎの一手に自分で記録した予定)。7日以内・期日を過ぎたもの。事実の表示のみ */}
        {dueList.length > 0 && (
          <div style={{ background: "#0f1d2b", border: "1.5px solid #7dd3fc55", borderRadius: 14, padding: "10px 14px", marginBottom: 12 }}>
            <div style={{ fontSize: 13, color: "#bae6fd", fontWeight: 700, marginBottom: 4 }}>📌 次に見る日が近い銘柄</div>
            {dueList.map((d) => (
              <button key={d.stock.id + d.kind} onClick={() => openDetail(d.stock.id)} style={{
                all: "unset", cursor: "pointer", display: "block", fontSize: 12, color: "#c7e7f7", lineHeight: 1.7,
              }}>
                <span style={{ fontFamily: "'DotGothic16', monospace", color: "#7dd3fc", marginRight: 6 }}>
                  {+d.date.slice(5, 7)}/{+d.date.slice(8, 10)}{d.days === 0 ? "(今日)" : d.days > 0 ? `(あと${d.days}日)` : `(${-d.days}日過ぎ)`}
                </span>
                <b>{d.stock.name}</b>{d.text ? `：${d.text}` : ""}
              </button>
            ))}
            <div style={{ fontSize: 10.5, color: "#6b8aa0", marginTop: 4 }}>あなたが事前に決めた予定と条件の控えです。タップで🧭つぎの一手へ</div>
          </div>
        )}

        {/* ⚖️ 信用の返済期限(自分で記録した日付の事実だけ) */}
        {marginDue.length > 0 && (
          <div data-margin-due style={{ background: "#0e1122", border: "1.5px solid #2a3050", borderRadius: 14, padding: "10px 14px", marginBottom: 12 }}>
            <div style={{ fontSize: 13, color: "#fcd34d", fontWeight: 700, marginBottom: 4 }}>⚖️ 信用の返済期限</div>
            {marginDue.map(({ stock: s, lot, days }) => (
              <button key={lot.id} onClick={() => openDetail(s.id)} style={{ appearance: "none", border: 0, background: "none", font: "inherit", textAlign: "left", cursor: "pointer", display: "block", width: "100%", padding: "2px 0", fontSize: 12, color: "#dfe4ff", lineHeight: 1.7 }}>
                <span style={{ color: "#fcd34d", marginRight: 6 }}>{+lot.due.slice(5, 7)}/{+lot.due.slice(8, 10)}（{days === 0 ? "今日" : days > 0 ? `あと${days}日` : `${-days}日過ぎ`}）</span><b>{s.name}</b> {Number(lot.shares).toLocaleString()}株
              </button>
            ))}
            <div style={{ fontSize: 10.5, color: "#8088ad", marginTop: 4 }}>あなたが記録した期限です。正しい期限は証券会社の画面で確かめてください</div>
          </div>
        )}

        {/* バックアップ催促(データ消失対策。記録があり14日以上未バックアップ/未実施のとき・1日1回) */}
        {backupStale && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, background: "#2a1414", border: "1.5px solid #f8717166", borderRadius: 14, padding: "10px 14px", marginBottom: 12 }}>
            <span style={{ fontSize: 22 }}>💾</span>
            <span style={{ flex: 1, fontSize: 13, color: "#fca5a5", lineHeight: 1.6 }}>
              {lastBackup ? `前回の控えから${backupDays}日たっています。` : "まだ一度も控えを書き出していません。"}
              端末の都合でデータが消えることがあります。<b>いま書き出しておくと安心です</b>
            </span>
            <button onClick={() => setPanel("data")} style={{ all: "unset", cursor: "pointer", background: "#f87171", color: "#2a0505", fontWeight: 800, fontSize: 12, borderRadius: 8, padding: "7px 12px", whiteSpace: "nowrap" }}>書き出す</button>
            <button onClick={() => {
              setBackupNagDismissed(true);
              try { localStorage.setItem("kabu-backupnag", today()); } catch (e) { /* 保存できなくても今セッションは消える */ }
            }} className="kzHit" style={{ all: "unset", cursor: "pointer", color: "#8b93b8", fontSize: 16, padding: 4 }}>✕</button>
          </div>
        )}

        {/* トリガー点検の案内(30日経過銘柄があるとき、1日1回) */}
        {due.length > 0 && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, background: "#2e230e", border: "1.5px solid #fbbf2466", borderRadius: 14, padding: "10px 14px", marginBottom: 12 }}>
            <span style={{ fontSize: 22 }}>🔔</span>
            <span style={{ flex: 1, fontSize: 13, color: "#fcd34d", lineHeight: 1.5 }}>
              点検の時間です！ 前提のチェックが30日以上あいた銘柄が<b>{due.length}件</b>あります
            </span>
            <button onClick={() => setPanel("check")} style={{ all: "unset", cursor: "pointer", background: "#fbbf24", color: "#221a00", fontWeight: 800, fontSize: 12, borderRadius: 8, padding: "7px 12px", whiteSpace: "nowrap" }}>点検する</button>
            <button onClick={() => {
              setCheckNagDismissed(true);
              try { localStorage.setItem("kabu-checknag", today()); } catch (e) { /* 保存できなくても今セッションは消える */ }
            }} className="kzHit" style={{ all: "unset", cursor: "pointer", color: "#8b93b8", fontSize: 16, padding: 4 }}>✕</button>
          </div>
        )}
        </>)}

        {view === "ranch" && <RanchView stocks={stocks} fund={fund.sum} activity={activity} quotes={quotes} onSelect={openDetail} guardian={guardianFrom(fund.sum)} onTree={() => goSeg("fund")} />}
        {view === "today" && <DailyView stocks={stocks} fund={fund.sum} onFund={() => goSeg("fund")} onSelect={openDetail} onQuotes={(m) => setQuotes((q) => ({ ...q, ...m }))} />}
        {/* 分析の3つ(全体・個別株・積立)は、上から「大きい数字→推移→内わけ」の同じ形(parts.jsx) */}
        {view === "analysis" && <AssetTabs value={seg} onChange={pickSeg} />}
        {view === "analysis" && seg === "all" && <TotalView stocks={stocks} quotes={quotes} fund={fund} onFund={() => goSeg("fund")} />}
        {view === "analysis" && seg === "fund" && <FundsView fund={fund} />}
        {view === "analysis" && seg === "loan" && <LoansView data={loan} />}
        {view === "analysis" && seg === "stock" && <StockTop stocks={stocks} quotes={quotes} />}
        {view === "analysis" && seg === "stock" && <AnalysisView stocks={stocks} onSelect={(id) => openDetail(ownerIdOf(id))} />}
        {view === "album" && <AlbumView stocks={stocks} onSelect={(id) => openDetail(ownerIdOf(id))} onSaveLesson={saveLesson} onSaveTrade={saveTrade} />}

        {view === "dex" && (<>
        {/* 操作列: さがす・登録は1段、そのほかは4つ並びの小さなボタン */}
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto auto", gap: 7, marginBottom: 8 }}>
        <input
          value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder="🔍 名前・コードで検索"
          style={{ width: "100%", boxSizing: "border-box", background: "#12152a", border: "1px solid #2a3050", borderRadius: 10, color: "#eef1ff", padding: "10px 12px", fontSize: 13, outline: "none", boxShadow: "inset 0 2px 6px rgba(0,0,0,.45)" }}
        />
        {/* 📚 メモ本文などを全銘柄から探す(lib/find.js)。左の欄に打った言葉があれば、それで探し始める */}
        <PressButton title="記録をさがす" color="#4ade80" onClick={() => { findMemo.current = { q: search.trim() }; setFinding(true); }} style={{ padding: "0 10px", fontSize: 12 }}>📚 記録</PressButton>
        <PressButton color="#ffd166" filled onClick={() => { setSelectedId(null); setFormMode("add"); }} style={{ padding: "0 14px", fontSize: 13, fontWeight: 800 }}>＋ ゲット</PressButton>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 6, marginBottom: 10 }}>
          {[["#ffd166", "badges", `🎖 実績 ${unlockedCount}`], ["#fbbf24", "check", `🔔 点検${due.length ? ` ${due.length}` : ""}`], ["#4ade80", "data", "💾 控え"]].map(([c, k, l]) => (
            <PressButton key={k} color={c} onClick={() => setPanel(k)} style={{ padding: "6px 2px", fontSize: 12 }}>{l}</PressButton>
          ))}
        </div>
        {/* 状態の切り替え: いつも出しておき、1回押すだけで替わる(2026-12末・オーナー要望)。タイプは下の「しぼりこみ」 */}
        <div data-status-tabs style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0,1fr))", gap: 5, marginBottom: 10 }}>
          {[["all", "すべて", "#eef1ff", stocks.length], ["hold", "⭐ 保有", STATUSES.hold.color, holdCount], ["watch", "👀 ウォッチ", STATUSES.watch.color, watchCount], ["sold", "🕊️ リリース", "#cbd5e1", stocks.length - holdCount - watchCount]].map(([k, label, col, n]) => {
            const on = filterStatus === k;
            return (
              <button key={k} data-status={k} aria-pressed={on} onClick={() => setFilterStatus(k)} style={{ appearance: "none", font: "inherit", cursor: "pointer", minWidth: 0, padding: "7px 1px 6px", borderRadius: 10, border: `1.5px solid ${on ? col : "#252b48"}`, background: on ? `${col}24` : "#0e1122", color: on ? col : "#8b93b8", fontSize: 12, fontWeight: 700, lineHeight: 1.35, whiteSpace: "nowrap" }}>
                {label}<br /><span style={{ fontSize: 13, fontFamily: "'DotGothic16', monospace" }}>{n}</span>
              </button>
            );
          })}
        </div>
        {filterOpen && (<>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
          <FilterChip active={filterType === "all"} onClick={() => setFilterType("all")} color="#8b93b8">全タイプ</FilterChip>
          {Object.entries(TYPES).map(([k, t]) => (
            <FilterChip key={k} active={filterType === k} onClick={() => setFilterType(filterType === k ? "all" : k)} color={t.color}>{t.icon} {t.label}</FilterChip>
          ))}
        </div>
        </>)}

        {/* 並び替え */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 12 }}>
          <button className="kzHit" onClick={() => setFilterOpen(!filterOpen)} aria-expanded={filterOpen} style={{ all: "unset", cursor: "pointer", fontSize: 12, color: filterType !== "all" ? "#ffd166" : "#8b93b8" }}>
            {filterOpen ? "▲" : "▼"} タイプでしぼる{filterType !== "all" ? `・${TYPES[filterType].label}` : ""} <span style={{ color: "#8088ad" }}>{filtered.length}匹</span>
          </button>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#8b93b8" }}>
            ↕ 並び
            <select value={sortKey} onChange={(e) => changeSort(e.target.value)}
              style={{ background: "#12152a", color: "#eef1ff", border: "1px solid #2a3050", borderRadius: 10, padding: "5px 8px", fontSize: 16, outline: "none" }}>
              {SORTS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </label>
        </div>

        {/* 図鑑グリッド */}
        {filtered.length === 0 ? (
          <div style={{ textAlign: "center", padding: "50px 20px", color: "#8088ad", border: "2px dashed #2a3050", borderRadius: 18, fontSize: 13 }}>
            <div style={{ fontSize: 34, marginBottom: 8 }}>🌿</div>
            条件に合う銘柄がいません。<br />「＋あたらしくゲット」でリサーチ済みの銘柄を登録しよう
          </div>
        ) : (
          <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fill, minmax(155px, 1fr))" }}>
            {filtered.map((s) => (
              <DexCard key={s.id} stock={s} onClick={() => openDetail(s.id)} stopLossState={stopLossMap[s.id]} aimState={aimMap[s.id] && aimMap[s.id].state} />
            ))}
          </div>
        )}
        </>)}

        <div style={{ textAlign: "center", fontSize: 10.5, color: "#737ba0", marginTop: 30, lineHeight: 1.8 }}>
          データと調査記録はこのアカウント専用に保存され、次回も引き継がれます（テキストのみ・画像不可）。<br />
          Lv・CP・レアリティ・鮮度は研究の蓄積を表す遊びの指標で、売買推奨ではありません。AI下書きの数値は必ず検証してください。
        </div>
      </div>

      {/* 下に固定したタブ。詳細などのモーダル(z 50〜)より下に置く */}
      <nav style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 30, background: "rgba(10,13,28,.97)", borderTop: "1px solid #2a3050", padding: "6px 10px calc(env(safe-area-inset-bottom, 0px) + 6px)" }}>
        <div style={{ maxWidth: 560, margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(5, minmax(0,1fr))", gap: 6 }}>
          {[["dex", "📕", "図鑑"], ["today", "📅", "今日"], ["ranch", "🏞", "牧場"], ["analysis", "📊", "分析"], ["album", "🎓", "アルバム"]].map(([k, icon, label]) => (
            <button key={k} className="kzBtn" aria-current={view === k ? "page" : undefined} onClick={() => { if (view !== k) sfx("tab"); setView(k); setAlertOpen(null); window.scrollTo({ top: 0 }); }}
              style={{ flexDirection: "column", gap: 2, padding: "5px 0 4px", borderRadius: 10, boxShadow: "none", fontFamily: "'DotGothic16', monospace", fontSize: 10.5, color: view === k ? "#ffd166" : "#8b93b8", background: view === k ? "#ffd1661f" : "transparent" }}>
              <span style={{ fontSize: 18, lineHeight: 1, filter: view === k ? "none" : "grayscale(.7)", opacity: view === k ? 1 : .75 }}>{icon}</span><span>{label}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* モーダル群 */}
      {selected && formMode !== "edit" && panel !== "noteEditor" && panel !== "ai" && (
        <DetailModal
          stock={selected}
          notes={notesCache[selected.id] || []}
          notesLoading={notesLoading && !notesCache[selected.id]}
          onClose={() => setSelectedId(null)}
          onUpdate={updateStock}
          onDelete={deleteStock}
          onLog={addLogEntry}
          onOpenNoteEditor={() => { setFindFocus(null); setPanel("noteEditor"); }}
          onOpenAi={() => { setFindFocus(null); setPanel("ai"); }}
          onDeleteNote={deleteNote}
          onSaveFundamentals={saveFundamentals}
          onSaveTrades={saveTrades}
          onPatch={patchStock}
          focus={findFocus}
        />
      )}
      {finding && !selected && <FindModal stocks={stocks} loadAll={loadAllNotes} memo={findMemo} onOpen={openDetail} onClose={() => setFinding(false)} />}
      {formMode === "add" && <StockForm onSave={addStock} onCancel={() => setFormMode(null)} />}
      {formMode === "edit" && selected && <StockForm initial={selected} onSave={saveEdit} onCancel={() => setFormMode(null)} />}
      {panel === "noteEditor" && selected && (
        <NoteEditor stock={selected} hasPrev={(notesCache[selected.id] || []).length > 0} onSave={addNote} onCancel={() => setPanel(null)} />
      )}
      {panel === "ai" && selected && (
        <AiAssistant stock={selected} onSaveAsNote={saveAiDraft} onClose={() => setPanel(null)} />
      )}
      {panel === "species" && <CollectionDexModal stocks={stocks} onSelect={openDetail} onClose={() => setPanel(null)} />}
      {panel === "badges" && <BadgeModal stocks={stocks} stamps={stamps.length} onClose={() => setPanel(null)} />}
      {panel === "data" && <DataPortModal stocks={stocks} onExport={exportAll} onImport={importAll} onBackupDone={markBackupDone} specials={getSpecials()} specialsVer={specialsVer} onSpecialPack={importSpecialPack} onClearSpecials={removeSpecialPack} onClose={() => setPanel(null)} />}
      {panel === "check" && <TriggerCheckModal due={due} onAnswer={answerTriggerCheck} onClose={() => setPanel(null)} />}
      {graduating && <GraduationModal stock={graduating} quote={quotes[graduating.id]} onConfirm={confirmGraduation} onCancel={() => setGraduating(null)} />}
    </div>
  );
}
