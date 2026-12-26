/* 進化パターン: タイプ(セクター)ごとの進化プール
   ステージアップの瞬間にプールから1つ抽選し、stock.evoPattern に永久保存する。
   (姿の決定論は「抽選結果を保存する」ことで維持——開くたびに変わることはない)
   保存がない古いデータは hashStr(コード) から決定論的にフォールバックする。 */

// かざりの種類(描画ロジックは lib/sprites.js の applyEvoPattern)
// 2026-11 見直し(オーナー指摘「角やキラキラは分かるが、よく分からないものが多い」):
//   分かりにくかった7つを「ひと目で何か分かる、身につける物」に入れ替えた。
//   ツノ・ツバサ・オーラ(キラキラ)はそのまま。マントも試したが、12pxでは「赤いひれ」にしか見えなかったので はっぱ にした。
export const EVO_KINDS = {
  horns:  { name: "ツノ" },
  wings:  { name: "ツバサ" },
  aura:   { name: "まわるほし" }, // 旧「キラキラ」→「ほしくず」。またたく✦は色を変えても なごり と似ていたので、小さな玉が体のまわりを回る効果に作り替えた(キーはそのまま)
  halo:   { name: "てんしのわ" },
  hat:    { name: "まほうのぼうし" },
  ribbon: { name: "リボン" },
  flower: { name: "おはな" },
  leaf:   { name: "はっぱ" },
  scarf:  { name: "マフラー" },
  wand:   { name: "ほしのつえ" },
};
export const EVO_KIND_KEYS = Object.keys(EVO_KINDS);

// 保存済みの古いかざり → 新しいかざり(データは書き換えず、読むときに読み替える。同期でも食い違わない)
const EVO_RENAME = { antenna: "halo", crest: "hat", ears: "ribbon", crystal: "flower", spikes: "leaf", tail: "scarf", flame: "wand" };
export const normEvo = (kind) => (kind ? EVO_RENAME[kind] || kind : kind);

// タイプごと3種の進化プール(はじめて進化したときの抽選用。🔮転生では全10種類から出る)
// ⚠ 並びは変えないこと: 保存の無い古いデータは hashStr(コード) % 3 でここから選ぶ(順番が変わると姿が変わる)
export const EVO_POOLS = {
  cosmo:  ["halo", "aura", "flower"],
  metal:  ["horns", "leaf", "hat"],
  spark:  ["wand", "halo", "leaf"],
  build:  ["horns", "hat", "leaf"],
  play:   ["ribbon", "hat", "aura"],
  drive:  ["wings", "leaf", "horns"],
  life:   ["ribbon", "scarf", "aura"],
  tech:   ["halo", "flower", "aura"],
  money:  ["flower", "aura", "scarf"],
  market: ["ribbon", "wings", "scarf"],
  basket: ["ribbon", "halo", "wand"],
};

export const evoPoolFor = (type) => EVO_POOLS[type] || EVO_POOLS.metal;

/* 進化演出ガチャ(進化の瞬間に抽選される。研究行動だけがトリガー・株価は無関係=不変条件5)
   2026-11 オーナー要望で「種類」を増やした: 階級(通常70%/レア25%/超レア5%)は従来どおり、
   レアと超レアの中で演出の種類を引く。レア以上を引くと、その後のクリーチャーに
   さりげない「なごり」(ときどき花びらが舞う等)が残る。なごりは stock.evoFx に永久保存(不変条件6の考え方)。
   進化のたびに引くので、より上の階級を引いたときだけ なごり が入れ替わる(同じ階級なら最初のまま) */
export const EVO_FX_TIERS = [
  { key: "ultra",  rate: 0.05, name: "超レア演出" },
  { key: "rare",   rate: 0.25, name: "レア演出" },
  { key: "normal", rate: 0.70, name: "通常演出" },
];
export const EVO_FX_TIER_NAME = { normal: "ふつう", rare: "レア", ultra: "超レア" };
const TIER_RANK = { normal: 0, rare: 1, ultra: 2 };

// 演出の種類。trace=なごりの説明(カードのうら面・セレモニーに出す)
export const EVO_FX = {
  kirari:  { tier: "normal", name: "きらり",           icon: "✨", trace: null },
  ryusei:  { tier: "rare",   name: "ながれぼし",       icon: "🌠", trace: "数秒おきに、尾を引く流れ星が頭の上を横切る" },
  sakura:  { tier: "rare",   name: "はなふぶき",       icon: "🌸", trace: "さくらの花びらがひらひら舞い落ちる" },
  inazuma: { tier: "rare",   name: "いなずま",         icon: "⚡", trace: "数秒おきに、左右で稲妻がピカッと光る" },
  shabon:  { tier: "rare",   name: "しゃぼんだま",     icon: "🫧", trace: "しゃぼん玉がふわふわのぼっていく" },
  // 2026-12末 追加(オーナー要望: 種類が少ないと、最終的にみんな同じ演出になる)。レア・超レアとも10種類
  hanabi:  { tier: "rare",   name: "はなび",           icon: "🎆", trace: "ときどき、まわりで小さな花火がひらく" },
  yuki:    { tier: "rare",   name: "ゆきのけっしょう", icon: "❄️", trace: "雪の結晶がきらきら舞い落ちる" },
  uzushio: { tier: "rare",   name: "うずしお",         icon: "🌊", trace: "足もとに波が寄せて、しぶきがはねる" },
  momiji:  { tier: "rare",   name: "もみじ",           icon: "🍁", trace: "赤や金のもみじがひらひら舞う" },
  onpu:    { tier: "rare",   name: "おんがく",         icon: "🎵", trace: "音符がゆれながらのぼっていく" },
  kusudama: { tier: "rare",  name: "くすだま",         icon: "🎊", trace: "色とりどりの紙ふぶきが降ってくる" },
  ginga:   { tier: "ultra",  name: "ぎんが",           icon: "🌌", trace: "ときどき、うしろに銀河がうずまく" },
  ryujin:  { tier: "ultra",  name: "りゅうじん",       icon: "🐉", trace: "ときどき、小さな竜が頭の上を泳いでいく" },
  houou:   { tier: "ultra",  name: "ほうおう",         icon: "🪶", trace: "ときどき、七色のつばさが背にひらく" },
  tenkuu:  { tier: "ultra",  name: "てんくう",         icon: "🔔", trace: "ときどき、天から光がさして羽が舞う" },
  takara:  { tier: "ultra",  name: "たからばこ",       icon: "💎", trace: "足もとから宝石がぽんぽんはじける" },
  mahou:   { tier: "ultra",  name: "まほうじん",       icon: "🪄", trace: "ときどき、足もとに魔法陣が光る" },
  gorai:   { tier: "ultra",  name: "ごらいこう",       icon: "🌅", trace: "ときどき、うしろに朝日と後光がさす" },
  tokei:   { tier: "ultra",  name: "ときのとびら",     icon: "🕰️", trace: "ときどき、うしろに金の大時計があらわれる" },
  niji:    { tier: "ultra",  name: "にじのかなた",     icon: "🌈", trace: "ときどき、頭の上に小さな虹がふわっとかかって消える" },
  ougon:   { tier: "ultra",  name: "おうごんのかがやき", icon: "👑", trace: "体が金色に光り、まわりで金の光がきらめく" },
};
/* 種類を保存する前の古いデータ用。⚠ ここは増やさないこと(増やすと、いまいる子の なごり が勝手に変わる) */
const LEGACY_KINDS = { rare: ["ryusei", "sakura", "inazuma", "shabon"], ultra: ["niji", "ougon"] };
const KINDS_OF = (tier) => Object.keys(EVO_FX).filter((k) => EVO_FX[k].tier === tier);

/* 抽選 → { tier, kind } */
export const rollEvoFx = (rand = Math.random) => {
  const r = rand();
  const tier = r < EVO_FX_TIERS[0].rate ? "ultra" : r < EVO_FX_TIERS[0].rate + EVO_FX_TIERS[1].rate ? "rare" : "normal";
  const kinds = KINDS_OF(tier);
  return { tier, kind: kinds[Math.floor(rand() * kinds.length) % kinds.length] };
};

/* なごりの種類(なければ null)。種類を保存する前の古いデータは、階級(evoFxBest)と証券コードから決定論的に決める */
export const evoFxOf = (stock) => {
  if (!stock) return null;
  if (stock.evoFx && EVO_FX[stock.evoFx]) return stock.evoFx;
  const tier = stock.evoFxBest;
  if (tier !== "rare" && tier !== "ultra") return null;
  const kinds = LEGACY_KINDS[tier];
  const code = String(stock.code || stock.name || "");
  let h = 0;
  for (let i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) >>> 0;
  return kinds[h % kinds.length];
};

/* 🎞もう一度見るときの演出。そのステージの記録(evoFxLog。2026-11-14から保存)があればそれを、
   無い進化は、その子に残っている なごり の演出で再生する(どのステージで引いたかは分からないため。無ければ通常) */
export const replayFxOf = (stock, stageNo) => {
  const log = (Array.isArray(stock.evoFxLog) ? stock.evoFxLog : []).find((x) => !x.star && !x.reborn && Number(x.stage) === stageNo && EVO_FX[x.kind]);
  const kind = log ? log.kind : evoFxOf(stock) || "kirari";
  return { kind, tier: EVO_FX[kind].tier, logged: !!log };
};

/* これまでに引いた最高の階級(転生で引いたぶんも含む。実績用) */
export const drewUltra = (stock) => stock.evoFxBest === "ultra" || (stock.evoFxLog || []).some((x) => EVO_FX[x.kind] && EVO_FX[x.kind].tier === "ultra");
export const higherTier = (a, b) => ((TIER_RANK[a] ?? -1) >= (TIER_RANK[b] ?? -1) ? a : b);

/* 進化のときに引いた結果を銘柄に書き込む(演出の履歴・最高の階級・なごり) */
// star: デンセツの★が増えたときの抽選(2026-12末・オーナー要望)。記録には stage:5 と star:何個目か を残す
export const applyEvoFxRoll = (stock, roll, stageNo, date, star = 0) => {
  const curTier = stock.evoFxBest;
  const better = TIER_RANK[roll.tier] > (TIER_RANK[curTier] ?? -1);
  const out = { ...stock, evoFxBest: better ? roll.tier : curTier, evoFxLog: [...(stock.evoFxLog || []), { stage: stageNo, ...(star ? { star } : {}), kind: roll.kind, date }] };
  // なごりは「より上の階級」を引いたときだけ入れ替わる。古いデータ(種類なし)の子は、いまの なごり を先に確定させてから比べる
  const curKind = evoFxOf(stock);
  // (転生で なごり を自分で替えられるので、最高記録ではなく「いまの なごり」の階級と比べる)
  if (roll.tier !== "normal" && (!curKind || TIER_RANK[roll.tier] > TIER_RANK[EVO_FX[curKind].tier])) out.evoFx = roll.kind;
  else if (curKind) out.evoFx = curKind;
  return out;
};
