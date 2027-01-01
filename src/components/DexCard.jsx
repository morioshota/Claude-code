/* 図鑑カード(ステージで見た目が進化＋ポケポケ風のホロ演出)

   演出の考え方:
   - 傾き(3D): スクロール位置・指/カーソル・端末の傾きで rotateX/rotateY(`lib/cardfx.js`が駆動)。
     中身は translateZ で手前に浮かせてあるので、傾けると背景と中身がずれて立体感が出る
   - ホロ(虹の反射): レアリティと研究ステージで4段階。位置を傾きに連動させる
   - ⚠ preserve-3d は overflow/filter/opacity で無効化される。角丸のクリップは
     各レイヤーの border-radius にまかせ、overflow:hidden は使わないこと
   - レアリティ・ステージは「研究の蓄積量」の遊び指標であり、銘柄の良し悪しとは無関係(CLAUDE.md) */

import { useEffect, useRef } from "react";
import { Fit, Creature, RarityBadge, TypeChip, StatusBadge } from "./ui.jsx";
import { findSpecial } from "../lib/specials.js";

/* ステージ4以上の小さな王冠。クリーチャーの絵には描き足さず、カード上部の中央にさりげなく出す
   (2026-09末オーナー指摘: キャラに被せるより、カードのやや上に表示するほうが良い) */
const CROWN_PX = ["y..y..y", "yy.y.yy", "yyyryyy", "ggggggg"];
const CROWN_COL = { y: "#ffd166", g: "#d99a0b", r: "#ef4444" };
function PixelCrown() {
  // 後光がゆっくり脈打ち(kzCrownGlow)、光の筋が斜めに流れる(kzCrownShine)。筋は王冠の形で切り抜く
  return (
    <svg width={17} height={10} viewBox="0 0 7 4" shapeRendering="crispEdges" aria-label="王冠"
      style={{ display: "block", overflow: "visible", animation: "kzCrownGlow 2.6s ease-in-out infinite" }}>
      <defs>
        <clipPath id="kzCrownClip">
          {CROWN_PX.map((row, y) => [...row].map((c, x) => (c === "." ? null : <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />)))}
        </clipPath>
        <linearGradient id="kzCrownBand" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.9" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {CROWN_PX.map((row, y) => [...row].map((c, x) => (c === "." ? null : <rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" fill={CROWN_COL[c]} />)))}
      <g clipPath="url(#kzCrownClip)">
        <rect x="-2" y="-1" width="2.2" height="6" fill="url(#kzCrownBand)" transform="skewX(-20)"
          style={{ animation: "kzCrownShine 2.6s ease-in-out infinite", transformBox: "fill-box" }} />
      </g>
    </svg>
  );
}
import { TYPES, RARITIES } from "../data/constants.js";
import { starsOf, calcLevel, stageOf, rarityOf, urFxOf, freshInfo } from "../lib/stock.js";
import { sceneUrl } from "../lib/scenery.js";
import { registerCard, setPointer, clearPointer } from "../lib/cardfx.js";
import { hashStr, ymd } from "../lib/util.js";
import { PLAN_STEPS, nextReviewOf } from "../lib/plan.js";
import { AIM_COLOR } from "../lib/aim.js";

/* 損切りライン超過の警告柄(虎柄=工事現場のハザードテープ)。
   これはオーナー自身が決めたラインへの到達を知らせる目印で、売買の指示ではない */
const HAZARD_STRIPES = "repeating-linear-gradient(45deg, rgba(251,146,60,.30) 0 11px, rgba(0,0,0,.42) 11px 22px)";

const RADIUS = 13;

/* 演出の段階は研究ステージそのもの(1〜5)。レアリティも同じ数字。
   1 ルーキー … 演出なし
   2 レギュラー … 斜めに流れる光沢だけ(虹は出さない)
   3 エース … ここから虹の反射が出る＋内枠
   4 マスター … ＋細かい干渉縞＋外周の虹枠＋王冠
   5 デンセツ … ＋走査光＋四隅の装飾＋特別演出(5種から1つ・ひときわ豪華) */
const holoTierOf = (stock) => (stock.status === "sold" ? 0 : rarityOf(stock));

// 虹は3(SR)以降。強すぎるとカードの黒基調が飛ぶのでマスク(kzHoloSheet)と合わせて控えめに
const HOLO_OPACITY = [0, 0, 0, 0.26, 0.36, 0.30];
const GLARE_OPACITY = [0, 0, 0.30, 0.36, 0.42, 0.46];
const FINE_OPACITY = [0, 0, 0, 0, 0.30, 0.38];
// デンセツは特別演出のぶん虹を控えめにしてある(重ねすぎるとカードが白飛びする)
const UR_OPACITY = { spangle: 1, ember: 0.5, aurora: 0.34, prism: 0.9, rays: 0.5 };
/* 走査光。ステージ2から出す——手を止めていても光が斜めに流れるので、
   N(演出なし)とR(光沢だけ)の差がひと目で分かる */
const BEAM_OPACITY = [0, 0, 0.55, 0.7, 0.85, 1];

const HERO_H = 92; // クリーチャーの枠の高さ(px)。全部のカードで同じ

function DexCard({ stock, onClick, stopLossState, aimState }) {
  const t = TYPES[stock.type] || TYPES.metal;
  const rank = rarityOf(stock);
  const r = RARITIES.find((x) => x.key === rank) || RARITIES[0];
  const lv = calcLevel(stock);
  const stage = stageOf(lv);
  const special = findSpecial(stock.special); // 特別キャラ(当選で永久保存)
  const fresh = freshInfo(stock);
  const sold = stock.status === "sold";
  // 🧭 つぎの一手: ウォッチ中のすすみぐあい と、次に見る日が7日以内/過ぎている印(自分で決めた予定の事実のみ)
  const planStep = stock.status === "watch" && stock.plan ? PLAN_STEPS[stock.plan.step] : null;
  const review = nextReviewOf(stock);
  const over = stopLossState === "over";
  const near = stopLossState === "near";
  // 👀 ねらいめライン(ウォッチ中・自分で決めた指値への到達/5%以内)。損切りとは別の色(ミント)
  const aimHit = aimState === "hit", aimNear = aimState === "near";
  const tier = holoTierOf(stock);
  const urFx = urFxOf(stock);
  const rootRef = useRef(null);

  useEffect(() => registerCard(rootRef.current), []);

  const onScene = { background: "rgba(10,13,28,.66)", borderRadius: 6, padding: "0 5px", lineHeight: 1.5 };
  const layer = { position: "absolute", inset: 0, borderRadius: RADIUS, pointerEvents: "none" };

  return (
    <button
      ref={rootRef}
      className="kzCardRoot"
      onClick={onClick}
      onPointerMove={(e) => { if (e.pointerType !== "touch") setPointer(rootRef.current, e.clientX, e.clientY); }}
      onPointerDown={(e) => setPointer(rootRef.current, e.clientX, e.clientY)}
      onPointerUp={() => clearPointer(rootRef.current)}
      onPointerLeave={() => clearPointer(rootRef.current)}
      onPointerCancel={() => clearPointer(rootRef.current)}
      style={{
        all: "unset", cursor: "pointer", display: "block", position: "relative",
        borderRadius: RADIUS + 2, perspective: 900, WebkitTapHighlightColor: "transparent",
        padding: 2, // 虹のふち(ST4〜)の幅。無いカードも同じ幅を空けて、大きさをそろえる
        background: stage.no >= 4 && !sold
          ? "linear-gradient(120deg, #f0abfc, #ffd166, #4ade80, #60a5fa, #f0abfc)" : "transparent",
        backgroundSize: "300% 300%",
        animation: stage.no >= 4 && !sold ? "kzHolo 6s linear infinite" : "none",
        opacity: sold ? 0.55 : 1, filter: sold ? "grayscale(.7)" : "none",
      }}
    >
      {/* 3Dの土台。ここには overflow / filter / opacity を付けないこと(立体が潰れる) */}
      <div className="kzCard3d" style={{ borderRadius: RADIUS, height: "100%" }}>
        {/* --- 背面: 地色・柵・柄。中身より奥に置くので傾けるとずれて見える --- */}
        <div style={{
          ...layer,
          background: stage.no >= 3
            ? `radial-gradient(120% 90% at 50% 0%, ${t.dark} 0%, #12152a 65%)`
            : `linear-gradient(160deg, ${t.dark} 0%, #12152a 70%)`,
          border: over ? "2px solid #f87171"
            : near ? "2px dashed #fbbf24"
            : aimHit ? `2px solid ${AIM_COLOR}`
            : aimNear ? `2px dashed ${AIM_COLOR}`
            : stage.no >= 4 ? "none"
            : `${stage.no >= 2 ? 2 : 1.5}px solid ${sold ? "#374151" : t.color}${stage.no >= 3 ? "aa" : "66"}`,
          boxSizing: "border-box",
          boxShadow: over ? "0 0 18px rgba(248,113,113,.45)"
            : aimHit ? "0 0 18px rgba(94,234,212,.45)"
            : !sold && stage.no >= 3 ? r.glow : "none",
        }} />
        {/* 🖼 タイプごとの風景(動かない絵。lib/scenery.js)。下はカードの地色へ溶かす */}
        <div className="kzScene" style={{ position: "absolute", inset: 2, bottom: "auto", aspectRatio: "4 / 3", borderRadius: `${RADIUS - 2}px ${RADIUS - 2}px 0 0`, pointerEvents: "none",
          backgroundImage: `linear-gradient(180deg, rgba(10,13,28,.62) 0%, rgba(10,13,28,.2) 24%, rgba(10,13,28,.12) 62%, #12152a 99%), url(${sceneUrl(stock.type)})`,
          backgroundSize: "100% 100%" }} />
        {over && (
          <div style={{ ...layer, background: HAZARD_STRIPES, backgroundSize: "31px 31px", animation: "kzHazard 1.6s linear infinite" }} />
        )}
        {/* 虹の反射はステージ3(SR)から。位置(--hp)はスクロール・傾きに連動する */}
        {tier >= 3 && !sold && <div className="kzHoloSheet" style={{ ...layer, opacity: HOLO_OPACITY[tier] }} />}
        {tier >= 4 && !sold && <div className={`kzHoloFine kzHoloT-${stock.type}`} style={{ ...layer, opacity: FINE_OPACITY[tier] }} />}
        {/* 枠内の内枠。ステージ5は代わりに特別演出(下)が入るので出さない */}
        {tier >= 3 && tier < 5 && !sold && (
          <div style={{
            ...layer, inset: 4, borderRadius: RADIUS - 4,
            border: `1px solid ${tier >= 4 ? "rgba(255,231,168,.34)" : "rgba(255,255,255,.16)"}`,
            boxShadow: `inset 0 0 16px ${tier >= 4 ? "rgba(255,209,102,.14)" : "rgba(255,255,255,.07)"}`,
          }} />
        )}
        {/* デンセツの特別演出。5種のうち1つが証券コードから決まる(永久に変わらない) */}
        {tier >= 5 && !sold && (
          <div className={`kzUr kzUr-${urFx}`} style={{ ...layer, opacity: UR_OPACITY[urFx] }} />
        )}
        {/* 出だしを銘柄ごとにずらす。揃っていると全カードが一斉に光って安っぽく見える */}
        {tier >= 2 && !sold && (
          <div className="kzHoloBeam" style={{
            ...layer, opacity: BEAM_OPACITY[tier],
            animationDelay: `${((hashStr(String(stock.code || stock.id)) % 55) / 10).toFixed(1)}s`,
          }} />
        )}
        {/* デンセツだけの四隅の飾り */}
        {tier >= 5 && !sold && (
          <div className="kzCornerFx" style={layer}>
            {[["top", "left"], ["top", "right"], ["bottom", "left"], ["bottom", "right"]].map(([v, h]) => (
              <span key={v + h} style={{ position: "absolute", [v]: 5, [h]: 5, width: 11, height: 11,
                [`border${v === "top" ? "Top" : "Bottom"}`]: "1.5px solid rgba(255,231,168,.75)",
                [`border${h === "left" ? "Left" : "Right"}`]: "1.5px solid rgba(255,231,168,.75)",
                [`border${v === "top" ? "TopLeftRadius" : "BottomLeftRadius"}`]: h === "left" ? 5 : 0,
                [`border${v === "top" ? "TopRightRadius" : "BottomRightRadius"}`]: h === "right" ? 5 : 0,
              }} />
            ))}
          </div>
        )}

        {/* --- 中身: 手前に浮かせる(傾けたときの立体感) --- */}
        <div className="kzCardFg" style={{ position: "relative", padding: 12, boxSizing: "border-box", height: "100%" }}>
          {(over || near) && (
            <span style={{
              position: "absolute", top: -6, left: -6, zIndex: 3,
              fontFamily: "'DotGothic16', monospace", fontSize: 10.5, fontWeight: 700, letterSpacing: 0.5,
              background: over ? "#f87171" : "#fbbf24", color: "#2a0505",
              borderRadius: 5, padding: "1px 6px",
              animation: over ? "kzAura 1.1s ease-in-out infinite" : "none",
            }}>
              {over ? "⚠ ライン超過" : "⚠ まもなく"}
            </span>
          )}
          {!over && !near && (aimHit || aimNear) && (
            <span style={{
              position: "absolute", top: -6, left: -6, zIndex: 3,
              fontFamily: "'DotGothic16', monospace", fontSize: 10.5, fontWeight: 700, letterSpacing: 0.5,
              background: AIM_COLOR, color: "#042f2a", borderRadius: 5, padding: "1px 6px",
              animation: aimHit ? "kzAura 1.1s ease-in-out infinite" : "none",
            }}>
              {aimHit ? "👀 ねらいめ到達" : "👀 ねらいめ間近"}
            </span>
          )}
          {stage.no >= 3 && !sold && (
            <>
              <span style={{ position: "absolute", top: 6, left: 8, color: t.color, fontSize: 10, opacity: .8 }}>✦</span>
              <span style={{ position: "absolute", bottom: 1, right: 4, color: t.color, fontSize: 10, opacity: .8 }}>✦</span>
            </>
          )}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4, position: "relative" }}>
            {/* 王冠は左右の表示の幅に関係なく、カードの真ん中に置く */}
            {stage.no >= 4 && !sold && (
              <div style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", pointerEvents: "none" }}><PixelCrown /></div>
            )}
            {/* 風景の上でも読めるよう、文字の下に暗い地を敷く */}
            <span style={{ ...onScene, fontFamily: "'DotGothic16', monospace", fontSize: 10.5, color: "#c7cdec" }}>No.{String(stock.no).padStart(3, "0")}</span>
            <span style={onScene}><RarityBadge rarity={rank} size={13} /></span>
          </div>
          {/* クリーチャーはさらに手前(いちばん浮く層) */}
          <div className="kzCardHero" style={{
            /* 高さは固定(⚠ 絵の高さまかせにすると、種族の縦横の形でカードの大きさがばらばらになった=オーナー指摘)。足もとをそろえる */
            display: "flex", justifyContent: "center", alignItems: "flex-end", height: HERO_H, margin: "2px 0 8px",
            filter: sold ? "none" : `drop-shadow(0 0 ${6 + stage.no * 3}px ${t.color}${stage.no >= 3 ? "aa" : "66"})`,
            animation: stage.no >= 4 && !sold ? "kzAura 2.4s ease-in-out infinite" : "none",
          }}>
            <Creature live={!sold} stock={stock} size={stage.iconSize + 38} box={{ cell: 2.9 + stage.no * 0.16, w: 128, h: HERO_H + 6 }} sleeping={!!(fresh && fresh.days !== null && fresh.days > 90)} />
          </div>
          <div style={{ textAlign: "center", marginBottom: 4 }}>
            <span style={{
              fontFamily: "'DotGothic16', monospace", fontSize: 10.5, letterSpacing: 1,
              color: stage.no >= 4 ? "#ffd166" : stage.no >= 3 ? t.color : "#aab2d5", background: "rgba(10,13,28,.78)",
              border: `1px solid ${stage.no >= 4 ? "#ffd166" : stage.no >= 3 ? t.color : "#333a5c"}55`,
              borderRadius: 999, padding: "1px 8px",
            }}>
              {stage.no >= 4 ? "👑 " : ""}S{stage.no} {stage.name}{starsOf(stock) > 0 && <b data-stars style={{ color: "#fff3c4" }}> ★{starsOf(stock)}</b>}
            </span>
          </div>
          <div style={{ textAlign: "center", fontWeight: 800, fontSize: 14, color: "#eef1ff", lineHeight: 1.3 }}>
            <div style={{ height: 19 }}><Fit max={14}>{stock.name.length > 16 ? `${stock.name.slice(0, 15)}…` : stock.name}</Fit></div>
            <div style={{ fontFamily: "'DotGothic16', monospace", fontSize: 10, color: "#8b93b8", fontWeight: 400 }}>{stock.code}</div>
          </div>
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 5, height: 22, margin: "3px 0 8px", whiteSpace: "nowrap" }}>
            <TypeChip typeKey={stock.type} small />
            {special && <span style={{ fontFamily: "'DotGothic16', monospace", fontSize: 10.5, color: "#ffd166", textShadow: "0 0 8px rgba(255,209,102,.6)" }}>🌟 とくべつ</span>}
            {/* 🧭 すすみぐあい(ウォッチ中)と、次に見る日が7日以内/過ぎている印 */}
            {planStep && <span title={`すすみぐあい: ${planStep.label}`} style={{ fontSize: 12 }}>{planStep.icon}</span>}
            {review && review.days <= 7 && <span title={`次に見る日 ${ymd(review.date)}`} style={{ fontSize: 12 }}>📌</span>}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <StatusBadge status={stock.status} />
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              {fresh && <span title={fresh.label} style={{ fontSize: 12 }}>{fresh.icon}</span>}
              <span style={{ fontFamily: "'DotGothic16', monospace", fontSize: 12, color: "#ffd166" }}>Lv.{lv}</span>
            </span>
          </div>
        </div>

        {/* --- 最前面: 光沢。カードの表面で光が滑る感じを出す --- */}
        {tier >= 2 && !sold && <div className="kzGlare" style={{ ...layer, opacity: GLARE_OPACITY[tier] }} />}
      </div>
    </button>
  );
}

export { DexCard, holoTierOf };
