/* 銘柄の派生値: Lv/CP/ステージ/鮮度/実績判定/動きの元気さ
   いずれも「研究の蓄積量」の遊び指標であり売買推奨ではない */

import { STAGES, TITLES } from "../data/constants.js";
import { drewUltra } from "../data/evolution.js";
import { SPECIES_POOL } from "../data/species.js";
import { daysSince, hashStr, mulberry32 } from "./util.js";

const calcLevel = (s) => 1 + (s.logs?.length || 0) + (s.noteCount || 0) * 3;

const calcCP = (s) =>
  rarityOf(s) * 120 + calcLevel(s) * 35 + (s.bullets?.length || 0) * 20 + (s.risks?.length || 0) * 5;

const stageOf = (lv) => {
  let st = STAGES[0];
  for (const s of STAGES) if (lv >= s.min) st = s;
  return st;
};

/* レアリティは研究レベルから自動で決まる(ステージ番号と同じ1〜5)。
   自分で選ぶ設定は廃止した——「研究の蓄積量の指標」という位置づけと合わせるため。
   旧データの s.rarity は参照しない */
const rarityOf = (s) => stageOf(calcLevel(s)).no;

/* デンセツの★(2026-12・オーナー承認「デンセツの先」): ST5になったあとも、研究Lvが10上がるごとに★が1つ増える(上限なし)。
   研究の積み重ねだけで決まる遊び指標で、レアリティ・カードの演出の段階は変えない */
const STAR_STEP = 10;
const starsOfLevel = (lv) => { const min = STAGES[STAGES.length - 1].min; return lv < min ? 0 : Math.floor((lv - min) / STAR_STEP); };
const starsOf = (s) => starsOfLevel(calcLevel(s));
const nextStarIn = (lv) => STAGES[STAGES.length - 1].min + (starsOfLevel(lv) + 1) * STAR_STEP - lv; // つぎの★まであと何Lv

/* デンセツ(ST5)のカードに付く特別演出。5種のうち1つ。
   ⚠ 抽選は「ランダムに見える」が、シードは証券コードなので**永久に変わらない**
   （不変条件1「姿の決定論」/6「抽選結果は永久保存」と同じ考え方。
     内部IDやDate.now()をシードにすると開くたびに変わってしまう）*/
const UR_FX = ["spangle", "ember", "aurora", "prism", "rays"];
const urFxOf = (s) => UR_FX[Math.floor(mulberry32(hashStr(String(s.code || s.id || "") + ":urfx"))() * UR_FX.length) % UR_FX.length];

/* ---- 鮮度(最終調査日からの経過) ---- */

const freshInfo = (stock) => {
  if (stock.status === "sold") return null;
  const days = daysSince(stock.lastResearch);
  if (days === null) return { icon: "❔", label: "記録なし", color: "#5b6284", pct: 0, days: null };
  if (days <= 14) return { icon: "🌱", label: "みずみずしい", color: "#4ade80", pct: 100, days };
  if (days <= 45) return { icon: "🍃", label: "まだ新しい", color: "#a3e635", pct: 70, days };
  if (days <= 90) return { icon: "🍂", label: "風化しつつある", color: "#fbbf24", pct: 40, days };
  return { icon: "🥀", label: "要再調査", color: "#f87171", pct: 12, days };
};

/* ---- 種族(集める楽しさ) ----
   銘柄がどの種族か=証券コードで決まる(不変条件1と同じ抽選。sprites.js の buildPixels と必ず同じ結果になること) */
const speciesIndexOf = (stock) => {
  const type = SPECIES_POOL[stock.type] ? stock.type : "metal";
  const seedSrc = String(stock.code || stock.name || "??").toUpperCase().trim();
  return { type, index: Math.floor(mulberry32(hashStr(seedSrc))() * SPECIES_POOL[type].length) };
};
const speciesKey = (stock) => { const { type, index } = speciesIndexOf(stock); return `${type}:${index}`; };
/* 出会った種族(卒業生も含む=一度出会えば図鑑に残る)。Map<"type:index", 銘柄[]> */
const discoveredSpecies = (stocks) => {
  const m = new Map();
  stocks.forEach((s) => { const k = speciesKey(s); m.set(k, [...(m.get(k) || []), s]); });
  return m;
};
const SPECIES_TOTAL = Object.values(SPECIES_POOL).reduce((a, p) => a + p.length, 0);

/* 称号: 実績バッジの数で決まる(研究の積み重ねの遊び指標。銘柄の良し悪しとは無関係) */
const titleOf = (unlockedCount) => [...TITLES].reverse().find((t) => unlockedCount >= t.min) || TITLES[0];

/* ---- 実績バッジ(データから毎回導出。保存不要) ---- */

const evalAchievements = (stocks) => {
  const holds = stocks.filter((s) => s.status === "hold");
  const notesTotal = stocks.reduce((a, s) => a + (s.noteCount || 0), 0);
  const types = new Set(stocks.map((s) => s.type)).size;
  const unlocked = new Set();
  if (stocks.length >= 1) unlocked.add("first");
  if (stocks.length >= 10) unlocked.add("col10");
  if (types >= 5) unlocked.add("type5");
  if (types >= 10) unlocked.add("typeAll");
  if (notesTotal >= 1) unlocked.add("note1");
  if (notesTotal >= 10) unlocked.add("note10");
  if (stocks.some((s) => stageOf(calcLevel(s)).no >= 4)) unlocked.add("stage4");
  if (stocks.some((s) => stageOf(calcLevel(s)).no >= 5)) unlocked.add("stage5");
  if (holds.length > 0 && holds.every((s) => (s.triggers || []).length > 0)) unlocked.add("risk");
  if (holds.length > 0 && holds.every((s) => { const d = daysSince(s.lastResearch); return d !== null && d <= 45; })) unlocked.add("fresh");
  if (stocks.some((s) => s.shiny)) unlocked.add("shiny1");
  if (stocks.some((s) => drewUltra(s))) unlocked.add("ultraEvo");
  if (stocks.some((s) => s.lastTriggerCheck)) unlocked.add("check1");
  // 2026-11 追加(集める楽しさ)。どれも研究・記録の行動だけで決まる
  const species = discoveredSpecies(stocks).size;
  if (species >= 10) unlocked.add("species10");
  if (species >= 30) unlocked.add("species30");
  if (stocks.reduce((a, s) => a + (s.logs || []).length, 0) >= 30) unlocked.add("memo30");
  if (stocks.some((s) => (s.status === "sold" && (s.lesson || "").trim()) || (s.graduations || []).some((g) => (g.lesson || "").trim()))) unlocked.add("lesson1");
  if (stocks.some((s) => s.plan)) unlocked.add("plan1");
  return unlocked;
};

/* 実績の進み具合とメダル(2026-12)。goals の1つ目がバッジ、2つ目・3つ目は 銀・金のメダル。
   ⚠ バッジの数(称号・牧場の飾りの条件)は変えない。銘柄を増やすほど良い、と見えないよう、登録数・種族・タイプにはメダルを付けない */
const achProgress = (stocks, stamps = 0) => {
  const n = (f) => stocks.filter(f).length, holds = stocks.filter((s) => s.status === "hold");
  const notes = stocks.reduce((a, s) => a + (s.noteCount || 0), 0), memos = stocks.reduce((a, s) => a + (s.logs || []).length, 0), sp = discoveredSpecies(stocks).size;
  const st = (no) => n((s) => stageOf(calcLevel(s)).no >= no);
  const lessons = stocks.reduce((a, s) => a + (s.status === "sold" && (s.lesson || "").trim() ? 1 : 0) + (s.graduations || []).filter((g) => (g.lesson || "").trim()).length, 0);
  const P = (now, goals, unit) => ({ now, goals, unit });
  return {
    first: P(stocks.length, [1], "銘柄"), col10: P(stocks.length, [10], "銘柄"),
    type5: P(new Set(stocks.map((s) => s.type)).size, [5], "タイプ"), typeAll: P(new Set(stocks.map((s) => s.type)).size, [10], "タイプ"),
    note1: P(notes, [1], "件"), note10: P(notes, [10, 50, 150], "件"),
    stage4: P(st(4), [1, 5, 10], "匹"), stage5: P(st(5), [1, 5, 10], "匹"),
    risk: P(holds.filter((s) => (s.triggers || []).length > 0).length, [Math.max(1, holds.length)], "銘柄"),
    fresh: P(holds.filter((s) => { const d = daysSince(s.lastResearch); return d !== null && d <= 45; }).length, [Math.max(1, holds.length)], "銘柄"),
    shiny1: P(n((s) => s.shiny), [1], "匹"), ultraEvo: P(n((s) => drewUltra(s)), [1], "匹"),
    check1: P(n((s) => s.lastTriggerCheck), [1, 5, 10], "銘柄"), species10: P(sp, [10], "種族"), species30: P(sp, [30], "種族"),
    memo30: P(memos, [30, 100, 300], "件"), lesson1: P(lessons, [1, 5, 10], "件"), plan1: P(n((s) => s.plan), [1, 5, 10], "銘柄"),
    stamps: P(stamps, [10, 50, 100], "個"),
  };
};

const moveTierOf = (stock) => {
  const f = freshInfo(stock);
  if (!f || f.days === null) return 2;
  if (f.days <= 14) return 0;
  if (f.days <= 45) return 1;
  if (f.days <= 90) return 2;
  return 3;
};

// 実時間→時間帯(端末の時計を使用)

export { starsOf, starsOfLevel, nextStarIn, STAR_STEP, calcLevel, calcCP, stageOf, rarityOf, urFxOf, UR_FX, freshInfo, evalAchievements, achProgress, moveTierOf, speciesIndexOf, speciesKey, discoveredSpecies, SPECIES_TOTAL, titleOf };
