/* 演出レイヤー: 紙吹雪・星バースト・画面フラッシュ・シェイクと、
   進化セレモニー(通常/レア/超レアのガチャ演出)・色違いセレモニー。
   演出はすべて「研究行動」の結果にだけ反応する(株価・市場とは無関係)。
   prefers-reduced-motion の端末ではパーティクルを出さず静かなフェードに落とす。 */

import { useEffect, useRef, useState } from "react";
import { Creature } from "./ui.jsx";
import { TYPES, STAGES } from "../data/constants.js";
import { EVO_KINDS, EVO_FX } from "../data/evolution.js";
import { currentEvoOf } from "../lib/reborn.js";
import { sceneUrl } from "../lib/scenery.js";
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

/* 画面シェイク(bodyにクラスを付けて外す) */
export const shakeScreen = () => {
  if (reduced()) return;
  document.body.classList.remove("kz-shake");
  void document.body.offsetWidth; // アニメ再トリガー
  document.body.classList.add("kz-shake");
  setTimeout(() => document.body.classList.remove("kz-shake"), 600);
};

/* 演出の種類ごとの粒(2026-11)。mode: fall=上から舞い落ちる / rise=下からのぼる / streak=斜めに流れる / pop=中央からはじける */
export const burstParticles = (n, { chars, colors = ["#ffffff"], mode = "fall", size = [12, 22], dur = [1600, 2600] }) => {
  if (reduced()) return;
  const layer = document.getElementById("kz-fx-layer");
  if (!layer) return;
  const W = window.innerWidth, H = window.innerHeight;
  for (let i = 0; i < n; i++) {
    const el = document.createElement("div");
    el.textContent = chars[i % chars.length];
    const fs = size[0] + Math.random() * (size[1] - size[0]);
    el.style.cssText = `position:absolute;left:0;top:0;font-size:${fs}px;color:${colors[i % colors.length]};pointer-events:none;text-shadow:0 0 8px ${colors[i % colors.length]};`;
    layer.appendChild(el);
    let from, to;
    if (mode === "rise") {
      const x = Math.random() * W; from = `translate(${x}px,${H + 20}px) scale(.6)`; to = `translate(${x + (Math.random() - 0.5) * 120}px,${H * (0.1 + Math.random() * 0.4)}px) scale(1.2)`;
    } else if (mode === "streak") {
      const x = Math.random() * W * 0.9 + W * 0.2, y = Math.random() * H * 0.4 - 40; from = `translate(${x}px,${y}px) rotate(-35deg)`; to = `translate(${x - W * 0.6}px,${y + H * 0.45}px) rotate(-35deg)`;
    } else if (mode === "pop") {
      const a = Math.random() * Math.PI * 2, d = 80 + Math.random() * 220; from = `translate(${W / 2}px,${H * 0.45}px) scale(.3)`; to = `translate(${W / 2 + Math.cos(a) * d}px,${H * 0.45 + Math.sin(a) * d}px) scale(1.2)`;
    } else {
      const x = Math.random() * W; from = `translate(${x}px,-30px) rotate(0deg)`; to = `translate(${x + (Math.random() - 0.5) * 220}px,${H * (0.6 + Math.random() * 0.5)}px) rotate(${(Math.random() - 0.5) * 540}deg)`;
    }
    const anim = el.animate([{ transform: from, opacity: 0 }, { opacity: 1, offset: 0.12 }, { transform: to, opacity: 0 }],
      { duration: dur[0] + Math.random() * (dur[1] - dur[0]), easing: mode === "streak" ? "cubic-bezier(.3,0,.8,.6)" : "ease-out", delay: Math.random() * 700 });
    anim.onfinish = () => el.remove();
  }
};

/* 種類ごとの演出(セレモニーの「新しい姿」が出た瞬間に呼ぶ) */
const KIND_FX = {
  kirari: () => burstStars(8),
  ryusei: () => { burstParticles(14, { chars: ["✦", "★"], colors: ["#fde68a", "#ffffff", "#bae6fd"], mode: "streak", size: [14, 24], dur: [900, 1500] }); setTimeout(() => burstParticles(10, { chars: ["✦"], colors: ["#ffffff", "#fde68a"], mode: "streak", dur: [900, 1400] }), 900); },
  sakura: () => { burstParticles(46, { chars: ["❀", "✿", "•"], colors: ["#fbcfe8", "#f9a8d4", "#fff1f2"], mode: "fall", size: [12, 22], dur: [2400, 3800] }); },
  inazuma: () => { flashScreen("rgba(253,224,71,.55)"); shakeScreen(); setTimeout(() => flashScreen("rgba(255,255,255,.6)"), 260); burstParticles(10, { chars: ["⚡"], colors: ["#fde047"], mode: "pop", size: [20, 34], dur: [600, 1000] }); },
  shabon: () => { burstParticles(30, { chars: ["○", "◯", "°"], colors: ["#a5f3fc", "#e9d5ff", "#bfdbfe", "#ffffff"], mode: "rise", size: [14, 30], dur: [2400, 3800] }); },
  niji: () => { shakeScreen(); burstConfetti(140); burstStars(20); setTimeout(() => { burstConfetti(80); burstStars(14); }, 1200); },
  ougon: () => { shakeScreen(); flashScreen("rgba(255,209,102,.7)"); burstParticles(60, { chars: ["✦", "◆", "★"], colors: ["#ffd166", "#fde68a", "#f59e0b", "#fff7d6"], mode: "fall", size: [10, 20], dur: [1800, 3200] }); burstParticles(16, { chars: ["✦"], colors: ["#ffd166"], mode: "pop", dur: [800, 1300] }); },
};

/* パーティクルの受け皿(KabuDex直下に1つだけ置く) */
export function FxLayer() {
  return <div id="kz-fx-layer" style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 200, overflow: "hidden" }} />;
}

/* ============ 進化セレモニー(演出ガチャ: 通常70% / レア25% / 超レア5%) ============ */

const PRE_MS = 1300; // 進化まえの「ため」の長さ
const TIER_STYLE = {
  normal: { dur: 2600, label: "", border: "linear-gradient(120deg,#f0abfc,#ffd166,#4ade80,#60a5fa,#f0abfc)" },
  rare:   { dur: 3600, label: "★ レア演出 ★", border: "linear-gradient(120deg,#ffd166,#fff7d6,#ffd166,#f59e0b,#ffd166)" },
  ultra:  { dur: 5200, label: "🌈 超レア演出!! 🌈", border: "linear-gradient(120deg,#f87171,#ffd166,#4ade80,#60a5fa,#c084fc,#f87171)" },
};

/* 銘柄を「そのステージだったころの姿」にする(表示用の仮の銘柄。保存データは触らない) */
export const atStage = (stock, no) => ({ ...stock, noteCount: 0, logs: new Array(Math.max(0, STAGES[Math.max(0, no - 1)].min - 1)).fill({ date: "", text: "" }) });

const mono = "'DotGothic16', ui-monospace, monospace";
/* 全画面の舞台(2026-12): タイプの風景の中に、クリーチャーを大きく立たせる。進化・色違い・とくべつ・★で共通。
   以前は詳細画面の文字の上に小さな箱が出るだけだった。押すと閉じる(canClose のとき) */
function Stage({ stock, glow = "#ffffff", canClose = true, onDone, rays = false, raysBg, top, bottom, children }) {
  const t = TYPES[stock.type] || TYPES.metal;
  return (
    <div data-stage role="dialog" onClick={canClose ? onDone : undefined} style={{ position: "fixed", inset: 0, zIndex: 150, background: "#05070f", overflow: "hidden", animation: "kzStageIn .25s ease", cursor: "pointer", touchAction: "none" }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: "50%", height: "max(75vw, 62vh)", transform: "translateY(-66%)", backgroundImage: `url(${sceneUrl(stock.type)})`, backgroundSize: "cover", backgroundPosition: "center bottom", imageRendering: "pixelated", opacity: 0.62, WebkitMaskImage: "linear-gradient(transparent, #000 22%, #000 74%, transparent)", maskImage: "linear-gradient(transparent, #000 22%, #000 74%, transparent)" }} />
      {rays && <div style={{ position: "absolute", left: "50%", top: "44%", width: 900, height: 900, margin: "-450px 0 0 -450px", borderRadius: "50%", background: raysBg || `repeating-conic-gradient(${glow}38 0 9deg, transparent 9deg 22deg)`, WebkitMaskImage: "radial-gradient(circle, #000 10%, transparent 62%)", maskImage: "radial-gradient(circle, #000 10%, transparent 62%)", animation: "kzSpin 26s linear infinite" }} />}
      <div style={{ position: "absolute", inset: 0, background: `radial-gradient(46% 30% at 50% 44%, ${t.color}40, transparent 75%), linear-gradient(rgba(5,7,15,.72), transparent 26%, transparent 58%, rgba(5,7,15,.94) 80%)` }} />
      <div style={{ position: "absolute", left: 16, right: 16, top: "calc(env(safe-area-inset-top, 0px) + 9vh)", textAlign: "center", fontFamily: mono }}>{top}</div>
      <div style={{ position: "absolute", left: 0, right: 0, top: "56%", transform: "translateY(-100%)", display: "flex", justifyContent: "center", alignItems: "flex-end" }}>{children}</div>
      <div style={{ position: "absolute", left: 16, right: 16, top: "61%", textAlign: "center", fontFamily: mono }}>{bottom}</div>
      {canClose && <div style={{ position: "absolute", left: 0, right: 0, bottom: "calc(env(safe-area-inset-bottom, 0px) + 18px)", textAlign: "center", fontSize: 11, color: "#8b93b8" }}>タップでとじる</div>}
    </div>
  );
}

export function EvoCeremony({ evo, onDone }) {
  // evo: { stock, stage, tier, kind, replay }
  const doneRef = useRef(false);
  const finish = () => { if (!doneRef.current) { doneRef.current = true; onDone(); } };
  const style = TIER_STYLE[evo.tier] || TIER_STYLE.normal;
  // 演出の種類(2026-11)。古い呼び出し(種類なし)は階級の代表で
  const kind = EVO_FX[evo.kind] ? evo.kind : evo.tier === "ultra" ? "niji" : evo.tier === "rare" ? "ryusei" : "kirari";
  const fx = EVO_FX[kind];
  const label = evo.tier === "ultra" ? `${fx.icon} 超レア演出「${fx.name}」!! ${fx.icon}` : evo.tier === "rare" ? `★ レア演出「${fx.name}」 ★` : "";
  // 2段構え(2026-11): ①進化まえの姿がふるえて光をためる「おや…？」→ ②白く光って新しい姿が現れる
  const [phase, setPhase] = useState("before");
  const beforeStock = atStage(evo.stock, evo.stage.no - 1);

  useEffect(() => {
    sfx("charge");
    const t1 = setTimeout(() => {
      setPhase("after");
      sfx(evo.tier === "ultra" ? "evoUltra" : evo.tier === "rare" ? "evoRare" : "evo");
      flashScreen(evo.tier === "ultra" ? "rgba(255,209,102,.6)" : "rgba(255,255,255,.55)");
      (KIND_FX[kind] || KIND_FX.kirari)();
    }, PRE_MS);
    const t2 = setTimeout(finish, PRE_MS + style.dur + 2400); // 押さなければ自動で閉じる
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const t = TYPES[evo.stock.type] || TYPES.metal;
  const kindName = evo.stock.special ? null : (EVO_KINDS[currentEvoOf(evo.stock)] || {}).name || null;
  const after = phase === "after";
  const glow = evo.tier === "normal" ? "#ffffff" : "#ffd166";

  return (
    <Stage stock={evo.stock} glow={glow} canClose={after} onDone={finish} rays={after}
      raysBg={evo.tier === "ultra" && kind !== "ougon" ? "repeating-conic-gradient(#f8717150 0 12deg, #ffd16650 12deg 24deg, #4ade8050 24deg 36deg, #60a5fa50 36deg 48deg, #c084fc50 48deg 60deg)" : undefined}
      top={after
        ? <div className="kzEvoReveal">{label && <div style={{ fontSize: evo.tier === "ultra" ? 17 : 14, color: "#ffd166", marginBottom: 6 }}>{label}</div>}<div style={{ fontSize: 30, color: "#ffffff", letterSpacing: 6, textShadow: `0 0 18px ${t.color}, 0 3px 0 rgba(0,0,0,.5)` }}>シンカ！</div></div>
        : <div style={{ fontSize: 16, color: "#eef1ff" }}>おや…？<br />{evo.stock.name} のようすが…</div>}
      bottom={after && (
        <div style={{ animation: "kzStageRise .5s ease .25s both" }}>
          <div style={{ fontSize: 18, color: "#f2f4ff", lineHeight: 1.6 }}>{evo.stock.name} は<br /><span style={{ color: evo.stage.no >= 4 ? "#ffd166" : t.color }}>ST{evo.stage.no}「{evo.stage.name}」</span>になった！</div>
          <div data-before-after style={{ display: "inline-flex", alignItems: "flex-end", gap: 12, marginTop: 12, padding: "8px 16px", borderRadius: 12, background: "rgba(10,13,28,.72)", border: "1px solid rgba(255,255,255,.12)" }}>
            {[[beforeStock, "まえ"], null, [evo.stock, "いま"]].map((x) => (x ? <span key={x[1]} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, fontSize: 10, color: "#aab2d5" }}><Creature stock={x[0]} size={46} shadow={false} />{x[1]}</span> : <span key="a" style={{ color: "#8b93b8", paddingBottom: 26 }}>▶</span>))}
          </div>
          <div style={{ fontSize: 12, color: "#c7cdec", marginTop: 10, lineHeight: 1.7 }}>
            {kindName && <div>かざり：<span style={{ color: t.color }}>{kindName}</span>{evo.stage.no > 2 ? " が育った" : " が付いた"}</div>}
            {fx.trace && <div style={{ fontSize: 11 }}>{fx.icon} なごり：{fx.trace}</div>}
            {evo.replay && <div style={{ fontSize: 10.5, color: "#8b93b8" }}>（思い出の再生です。記録は変わりません）</div>}
          </div>
        </div>
      )}>
      {!after && <div style={{ position: "absolute", left: "50%", top: "50%", width: 190, height: 190, margin: "-95px 0 0 -95px", borderRadius: "50%", background: `radial-gradient(circle, #ffffffcc, ${t.color}66 45%, transparent 70%)`, animation: `kzStageCore ${PRE_MS}ms ease-in forwards` }} />}
      {after
        ? <div className="kzEvoReveal" style={{ filter: `drop-shadow(0 0 16px ${t.color})` }}><Creature stock={evo.stock} size={176} live /></div>
        : <div className="kzEvoCharge" style={{ position: "relative" }}><Creature stock={beforeStock} size={146} /></div>}
    </Stage>
  );
}

/* デンセツの★が増えた(研究Lvが10上がるごと) */
export function StarCeremony({ star, onDone }) {
  useEffect(() => {
    sfx("shiny"); flashScreen("rgba(255,209,102,.45)"); burstStars(24);
    const t2 = setTimeout(onDone, 4600);
    return () => clearTimeout(t2);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Stage stock={star.stock} glow="#ffd166" rays onDone={onDone}
      top={<div className="kzEvoReveal" style={{ fontSize: 28, color: "#ffd166", letterSpacing: 3, textShadow: "0 3px 0 rgba(0,0,0,.5)" }}>★{star.stars}</div>}
      bottom={<div style={{ fontSize: 17, color: "#f2f4ff", lineHeight: 1.7 }}>{star.stock.name} の研究が<br />デンセツ<span style={{ color: "#ffd166" }}>★{star.stars}</span>になった！<div style={{ fontSize: 11, color: "#aab2d5" }}>調査とメモの積み重ねのしるしです</div></div>}>
      <Creature stock={star.stock} size={176} live />
    </Stage>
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
