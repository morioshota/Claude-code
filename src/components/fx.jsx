/* 演出レイヤー: 紙吹雪・星バースト・画面フラッシュ・シェイクと、
   進化セレモニー(通常/レア/超レアのガチャ演出)・色違いセレモニー。
   演出はすべて「研究行動」の結果にだけ反応する(株価・市場とは無関係)。
   prefers-reduced-motion の端末ではパーティクルを出さず静かなフェードに落とす。 */

import { useEffect, useRef, useState } from "react";
import { Creature } from "./ui.jsx";
import { TYPES, STAGES } from "../data/constants.js";
import { EVO_KINDS, EVO_FX, evoFxOf } from "../data/evolution.js";
import { currentEvoOf } from "../lib/reborn.js";
import { sceneUrl } from "../lib/scenery.js";
import { buildPixels } from "../lib/sprites.js";
import { hashStr } from "../lib/util.js";
import { drawEvo, planOf, captionOf } from "./evoScenes.js";
import { sfx } from "../lib/sound.js";

const reduced = () =>
  typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const CONFETTI_COLORS = ["#ffd166", "#f0abfc", "#4ade80", "#60a5fa", "#f87171", "#fde047", "#ffffff"];

/* 紙吹雪をn枚、画面上部から降らせる(Web Animations APIで自動掃除) */
export const burstConfetti = (n = 60) => {
  if (reduced()) return;
  const layer = document.getElementById("kz-fx-layer");
  if (!layer) return;
  for (let i = 0; i < n; i++) {
    const el = document.createElement("div");
    const size = 5 + Math.random() * 6;
    el.style.cssText = `position:absolute;top:-20px;left:${Math.random() * 100}%;width:${size}px;height:${size * 0.6}px;background:${CONFETTI_COLORS[i % CONFETTI_COLORS.length]};pointer-events:none;`;
    layer.appendChild(el);
    const drift = (Math.random() - 0.5) * 240;
    const fall = window.innerHeight * (0.5 + Math.random() * 0.6);
    const anim = el.animate(
      [
        { transform: "translate(0,0) rotate(0deg)", opacity: 1 },
        { transform: `translate(${drift}px, ${fall}px) rotate(${360 + Math.random() * 720}deg)`, opacity: 0 },
      ],
      { duration: 1600 + Math.random() * 1800, easing: "cubic-bezier(.2,.6,.4,1)", delay: Math.random() * 400 }
    );
    anim.onfinish = () => el.remove();
  }
};

/* 星のきらめきを画面中央付近に放射 */
export const burstStars = (n = 14) => {
  if (reduced()) return;
  const layer = document.getElementById("kz-fx-layer");
  if (!layer) return;
  for (let i = 0; i < n; i++) {
    const el = document.createElement("div");
    el.textContent = i % 3 === 0 ? "✦" : "✨";
    el.style.cssText = `position:absolute;top:45%;left:50%;font-size:${12 + Math.random() * 16}px;color:#ffd166;pointer-events:none;`;
    layer.appendChild(el);
    const ang = Math.random() * Math.PI * 2;
    const dist = 60 + Math.random() * 180;
    const anim = el.animate(
      [
        { transform: "translate(-50%,-50%) scale(.4)", opacity: 1 },
        { transform: `translate(${Math.cos(ang) * dist - 50}px, ${Math.sin(ang) * dist - 50}px) scale(1.3)`, opacity: 0 },
      ],
      { duration: 800 + Math.random() * 700, easing: "ease-out", delay: Math.random() * 250 }
    );
    anim.onfinish = () => el.remove();
  }
};

/* 一瞬の画面フラッシュ */
export const flashScreen = (color = "rgba(255,255,255,.55)") => {
  if (reduced()) return;
  const layer = document.getElementById("kz-fx-layer");
  if (!layer) return;
  const el = document.createElement("div");
  el.style.cssText = `position:absolute;inset:0;background:${color};pointer-events:none;`;
  layer.appendChild(el);
  const anim = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, easing: "ease-out" });
  anim.onfinish = () => el.remove();
};

/* 画面シェイク。⚠ body をゆらすと、transform のせいで中の position:fixed(全画面の場面・下のタブ)が
   ページ全体を基準に置き直され、一瞬 大きくずれる。進化の場面があるときは、その絵だけをゆらす */
export const shakeScreen = () => {
  if (reduced()) return;
  const el = document.querySelector("[data-evo]") || document.body;
  el.classList.remove("kz-shake");
  void el.offsetWidth; // アニメ再トリガー
  el.classList.add("kz-shake");
  setTimeout(() => el.classList.remove("kz-shake"), 600);
};

/* パーティクルの受け皿(KabuDex直下に1つだけ置く) */
export function FxLayer() {
  return <div id="kz-fx-layer" style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 200, overflow: "hidden" }} />;
}

/* ============ 進化セレモニー(演出ガチャ: 通常70% / レア25% / 超レア5%) ============ */

/* 銘柄を「そのステージだったころの姿」にする(表示用の仮の銘柄。保存データは触らない) */
export const atStage = (stock, no) => ({ ...stock, noteCount: 0, logs: new Array(Math.max(0, STAGES[Math.max(0, no - 1)].min - 1)).fill({ date: "", text: "" }) });

const mono = "'DotGothic16', ui-monospace, monospace";
/* 全画面の舞台(2026-12): タイプの風景の中に、クリーチャーを大きく立たせる。進化・色違い・とくべつ・★で共通。
   以前は詳細画面の文字の上に小さな箱が出るだけだった。押すと閉じる(canClose のとき) */
function Stage({ stock, glow = "#ffffff", canClose = true, onDone, rays = false, canvas, foot, top, bottom, children }) {
  const t = TYPES[stock.type] || TYPES.metal;
  return (
    <div data-stage role="dialog" onClick={canClose ? onDone : undefined} style={{ position: "fixed", inset: 0, zIndex: 150, background: "#05070f", overflow: "hidden", animation: "kzStageIn .25s ease", cursor: "pointer", touchAction: "none" }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: "50%", height: "max(75vw, 62vh)", transform: "translateY(-66%)", backgroundImage: `url(${sceneUrl(stock.type)})`, backgroundSize: "cover", backgroundPosition: "center bottom", imageRendering: "pixelated", opacity: 0.62, WebkitMaskImage: "linear-gradient(transparent, #000 22%, #000 74%, transparent)", maskImage: "linear-gradient(transparent, #000 22%, #000 74%, transparent)" }} />
      {rays && <div style={{ position: "absolute", left: "50%", top: "44%", width: 900, height: 900, margin: "-450px 0 0 -450px", borderRadius: "50%", background: `repeating-conic-gradient(${glow}38 0 9deg, transparent 9deg 22deg)`, WebkitMaskImage: "radial-gradient(circle, #000 10%, transparent 62%)", maskImage: "radial-gradient(circle, #000 10%, transparent 62%)", animation: "kzSpin 26s linear infinite" }} />}
      <div style={{ position: "absolute", inset: 0, background: `radial-gradient(46% 30% at 50% 44%, ${t.color}40, transparent 75%), linear-gradient(rgba(5,7,15,.72), transparent 26%, transparent 58%, rgba(5,7,15,.94) 80%)` }} />
      {canvas}
      {/* 明るい場面(てんくう等)でも文字が読めるように、上下だけ暗くする */}
      {canvas && canClose && <div style={{ position: "absolute", inset: 0, pointerEvents: "none", background: "linear-gradient(rgba(5,7,15,.6), transparent 27%, transparent 57%, rgba(5,7,15,.74) 66%, rgba(5,7,15,.9))", animation: "kzStageIn .6s ease" }} />}
      <div style={{ position: "absolute", left: 16, right: 16, top: "calc(env(safe-area-inset-top, 0px) + 9vh)", textAlign: "center", fontFamily: mono }}>{top}</div>
      <div style={{ position: "absolute", left: 0, right: 0, top: "56%", transform: "translateY(-100%)", display: "flex", justifyContent: "center", alignItems: "flex-end" }}>{children}</div>
      <div style={{ position: "absolute", left: 16, right: 16, top: "61%", textAlign: "center", fontFamily: mono }}>{bottom}</div>
      {canClose && <div style={{ position: "absolute", left: 0, right: 0, bottom: "calc(env(safe-area-inset-bottom, 0px) + 18px)", textAlign: "center", fontSize: 11, color: "#8b93b8" }}>タップでとじる</div>}
      {foot}
    </div>
  );
}

/* 絵の格子 → 1マス1pxの canvas */
const artOf = (stock) => {
  const { grid, w, h } = buildPixels(stock, false), cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const g = cv.getContext("2d");
  grid.forEach((row, y) => row.forEach((c, x) => { if (c) { g.fillStyle = c; g.fillRect(x, y, 1, 1); } }));
  return cv;
};

/* 進化(演出ガチャ: 通常70% / レア25% / 超レア5%)。場面そのものは evoScenes.js(種類ごとに別の流れ) */
export function EvoCeremony({ evo, onDone }) {
  // evo: { stock, stage, tier, kind, replay, star, reborn, before, fxOnly }。reborn=転生(before=いまの姿・fxOnly=演出だけを引いた)。star=デンセツの★が増えたとき(姿は変わらず、★が付く)
  const doneRef = useRef(false), cvRef = useRef(null), jumpRef = useRef(0);
  const finish = () => { if (!doneRef.current) { doneRef.current = true; onDone(); } };
  // 古い呼び出し(種類なし)は階級の代表で
  const kind = EVO_FX[evo.kind] ? evo.kind : evo.tier === "ultra" ? "niji" : evo.tier === "rare" ? "ryusei" : "kirari";
  const fx = EVO_FX[kind], tier = fx.tier, plan = planOf(kind, tier);
  const [after, setAfter] = useState(false);
  const [say, setSay] = useState("");
  const beforeStock = evo.before ? evo.before : evo.star || evo.reborn ? evo.stock : atStage(evo.stock, evo.stage.no - 1);

  useEffect(() => {
    const cv = cvRef.current, g = cv.getContext("2d"), t0 = performance.now(), calm = reduced();
    const art = { before: artOf(beforeStock), after: artOf(evo.stock) };
    const big = Math.max(art.before.width, art.after.width);
    const scene = { g, ...art, kind, tier, color: (TYPES[evo.stock.type] || TYPES.metal).color, z: big > 46 ? 104 / big : 3, variant: hashStr(`${evo.stock.code || evo.stock.name}:${evo.stage.no}${evo.star ? `*${evo.star}` : ""}:evo`) % 5 };
    let raf = 0, cue = 0, shown = false, last = null;
    const fit = () => { // 1ドット=2px(大きい画面では3px)。足もとは画面の56%(風景の地面)
      const d = window.innerHeight > 1000 ? 3 : 2;
      cv.width = Math.ceil(window.innerWidth / d); cv.height = Math.ceil(window.innerHeight / d);
      Object.assign(scene, { W: cv.width, H: cv.height, cx: Math.round(cv.width / 2), gy: Math.round(cv.height * 0.56) });
    };
    fit(); window.addEventListener("resize", fit);
    const loop = () => {
      const t = calm ? plan.reveal + 3 : (performance.now() - t0) / 1000 + jumpRef.current;
      while (cue < plan.cues.length && plan.cues[cue][0] <= t) { const [at, name, shake] = plan.cues[cue++]; if (t - at < 0.25) { sfx(name); if (shake) shakeScreen(); } }
      const text = captionOf(tier, plan, t, evo.stock.name);
      if (text !== last) { last = text; setSay(text); }
      if (!shown && t >= plan.reveal) { shown = true; setAfter(true); }
      drawEvo(scene, t, plan);
      if (t > plan.reveal + { normal: 6, rare: 8, ultra: 11 }[tier]) { finish(); return; } // 押さなければ自動で閉じる
      if (!calm) raf = requestAnimationFrame(loop);
    };
    loop();
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", fit); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const skip = (e) => { e.stopPropagation(); jumpRef.current += plan.reveal; };
  const t = TYPES[evo.stock.type] || TYPES.metal;
  const kindName = evo.stock.special ? null : (EVO_KINDS[currentEvoOf(evo.stock)] || {}).name || null;
  const ultra = tier === "ultra";

  return (
    <Stage stock={evo.stock} canClose={after} onDone={finish}
      canvas={<canvas ref={cvRef} data-evo={kind} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", imageRendering: "pixelated" }} />}
      foot={!after && <button onClick={skip} style={{ position: "absolute", right: 14, bottom: "calc(env(safe-area-inset-bottom, 0px) + 14px)", appearance: "none", border: "1px solid rgba(255,255,255,.2)", background: "rgba(5,7,15,.5)", color: "#aab2d5", borderRadius: 999, padding: "7px 14px", fontSize: 11, cursor: "pointer" }}>スキップ ≫</button>}
      top={after
        ? <div className="kzEvoSlam">
            {tier !== "normal" && <div style={{ fontSize: ultra ? 17 : 14, marginBottom: 6, fontWeight: 700, ...(ultra ? { color: "transparent", backgroundImage: kind === "ougon" ? "linear-gradient(90deg,#f59e0b,#fff3c4,#ffd166,#fff3c4,#f59e0b)" : "linear-gradient(90deg,#ff7b7b,#ffd166,#7dee9a,#7fd4ff,#d29bff,#ff7b7b)", WebkitBackgroundClip: "text", backgroundClip: "text" } : { color: "#ffd166" }) }}>{ultra ? `★★★ 超レア「${fx.name}」 ★★★` : `★ レア「${fx.name}」 ★`}</div>}
            <div style={{ fontSize: ultra ? 38 : 30, color: "#ffffff", letterSpacing: evo.star ? 2 : 6, textShadow: `0 0 18px ${ultra ? "#ffd166" : t.color}, 0 3px 0 rgba(0,0,0,.6)` }}>{evo.star ? <span style={{ color: "#ffd166" }}>★{evo.star}</span> : evo.reborn ? <span style={{ letterSpacing: 4, color: "#e2c4ff" }}>テンセイ！</span> : "シンカ！"}</div>
          </div>
        : <div key={say} className="kzEvoSay" style={{ fontSize: say.length < 12 ? 20 : 16, color: "#eef1ff", whiteSpace: "pre-line", lineHeight: 1.6, textShadow: "0 2px 0 rgba(0,0,0,.6)" }}>{say}</div>}
      bottom={after && (
        <div style={{ animation: "kzStageRise .5s ease .25s both", textShadow: "0 1px 3px #000, 0 0 8px #000" }}>
          {evo.reborn ? <div style={{ fontSize: 17, color: "#f2f4ff", lineHeight: 1.6 }}>{evo.stock.name} の<br />{evo.replay ? "転生のときの演出" : evo.fxOnly ? "演出を引いた！" : "新しい転生先が あらわれた！"}</div> : <div style={{ fontSize: 18, color: "#f2f4ff", lineHeight: 1.6 }}>{evo.stock.name} {evo.star ? "の研究が" : "は"}<br /><span style={{ color: evo.stage.no >= 4 ? "#ffd166" : t.color }}>{evo.star ? `${evo.stage.name}★${evo.star}` : `ST${evo.stage.no}「${evo.stage.name}」`}</span>になった！</div>}
          {!evo.star && !(evo.reborn && (evo.replay || evo.fxOnly)) && <div data-before-after style={{ display: "inline-flex", alignItems: "flex-end", gap: 12, marginTop: 12, padding: "8px 16px", borderRadius: 12, background: "rgba(10,13,28,.82)", border: "1px solid rgba(255,255,255,.12)" }}>
            {[[beforeStock, evo.reborn ? "いま" : "まえ"], null, [evo.stock, evo.reborn ? "転生先" : "いま"]].map((x) => (x ? <span key={x[1]} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, fontSize: 10, color: "#aab2d5" }}><Creature stock={x[0]} size={46} shadow={false} />{x[1]}</span> : <span key="a" style={{ color: "#8b93b8", paddingBottom: 26 }}>▶</span>))}
          </div>}
          <div style={{ fontSize: 12, color: "#dfe4ff", marginTop: 10, lineHeight: 1.7 }}>
            {evo.star && <div style={{ fontSize: 11 }}>調査とメモの積み重ねのしるしです</div>}
            {kindName && !evo.star && !evo.reborn && <div>かざり：<span style={{ color: t.color }}>{kindName}</span>{evo.stage.no > 2 ? " が育った" : " が付いた"}</div>}
            {fx.trace && evoFxOf(evo.stock) === kind && <div style={{ fontSize: 11 }}>{fx.icon} なごり：{fx.trace}</div>}
            {evo.replay && <div style={{ fontSize: 10.5, color: "#aab2d5" }}>（思い出の再生です。記録は変わりません）</div>}
          </div>
        </div>
      )} />
  );
}

/* ============ 色違いセレモニー(調査記録の保存で低確率当選) ============ */

export function ShinyCeremony({ stock, onDone }) {
  useEffect(() => {
    sfx("shiny");
    flashScreen("rgba(240,171,252,.5)");
    burstStars(26);
    const t1 = setTimeout(() => { burstStars(18); sfx("sparkle"); }, 900);
    const t2 = setTimeout(onDone, 4200);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Stage stock={stock} glow="#f0abfc" rays onDone={onDone}
      top={<div className="kzEvoReveal" style={{ fontSize: 24, color: "#f5d0fe", textShadow: "0 3px 0 rgba(0,0,0,.5)" }}>✨ いろちがい だ！！ ✨</div>}
      bottom={<div style={{ fontSize: 16, color: "#f2f4ff", lineHeight: 1.7 }}>{stock.name} が<br />とくべつな色になった！<div style={{ fontSize: 11, color: "#aab2d5" }}>（確率5%・この色は永久に残ります）</div></div>}>
      <div style={{ filter: "drop-shadow(0 0 18px #f0abfc)" }}><Creature stock={{ ...stock, shiny: true }} size={176} /></div>
    </Stage>
  );
}

/* ============ 特別キャラのセレモニー(調査記録の保存で超低確率当選。種族と無関係) ============ */

export function SpecialCeremony({ stock, onDone }) {
  useEffect(() => {
    sfx("shiny");
    flashScreen("rgba(255,209,102,.55)");
    burstStars(34);
    const t1 = setTimeout(() => { burstStars(24); sfx("sparkle"); }, 900);
    const t2 = setTimeout(() => { burstStars(18); sfx("sparkle"); }, 1900);
    const t3 = setTimeout(onDone, 5600);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Stage stock={stock} glow="#ffd166" rays onDone={onDone}
      top={<div className="kzEvoReveal" style={{ fontSize: 21, color: "#ffd166", lineHeight: 1.5, textShadow: "0 3px 0 rgba(0,0,0,.5)" }}>🌟 とくべつなキャラ 🌟<br />が あらわれた！！</div>}
      bottom={<div style={{ fontSize: 16, color: "#f2f4ff", lineHeight: 1.7 }}>{stock.name} に<br />とくべつなキャラ が やってきた！<div style={{ fontSize: 11, color: "#aab2d5" }}>（登録したときだけの低確率・この姿は永久に残ります）</div></div>}>
      <div style={{ filter: "drop-shadow(0 0 18px #ffd166)" }}><Creature stock={stock} size={176} /></div>
    </Stage>
  );
}
