/* 共通UI部品: マークダウン表示/クリーチャー表示/バッジ/ゲージ/モーダル枠 */

import { useEffect, useState } from "react";
import { TYPES, RARITIES, STATUSES } from "../data/constants.js";
import { evoFxOf } from "../data/evolution.js";
import { buildPixels } from "../lib/sprites.js";
import { moveTierOf } from "../lib/stock.js";
import { hashStr, today } from "../lib/util.js";

function inlineBold(str, keyBase) {
  const parts = String(str).split("**");
  if (parts.length < 3) return str;
  return parts.map((p, i) =>
    i % 2 === 1 ? <b key={`${keyBase}-${i}`} style={{ color: "#ffe9a8" }}>{p}</b> : p
  );
}

function MdView({ text }) {
  const lines = String(text || "").split("\n");
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    // 表ブロック
    if (line.trim().startsWith("|")) {
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        const cells = lines[i].trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
        const isSep = cells.every((c) => /^:?-{2,}:?$/.test(c) || c === "");
        if (!isSep) rows.push(cells);
        i++;
      }
      out.push(
        <div key={`t${i}`} style={{ overflowX: "auto", margin: "8px 0" }}>
          <table style={{ borderCollapse: "collapse", fontSize: 12, minWidth: "60%" }}>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri}>
                  {r.map((c, ci) => (
                    <td key={ci} style={{
                      border: "1px solid #2a3050", padding: "4px 8px",
                      color: ri === 0 ? "#ffd166" : "#dfe4ff",
                      fontWeight: ri === 0 ? 700 : 400, whiteSpace: "nowrap",
                    }}>{inlineBold(c, `c${ri}-${ci}`)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }
    if (line.startsWith("### ")) out.push(<div key={i} style={{ fontSize: 13, fontWeight: 800, color: "#c7cdec", margin: "10px 0 2px" }}>{line.slice(4)}</div>);
    else if (line.startsWith("## ")) out.push(<div key={i} style={{ fontSize: 13, fontWeight: 800, color: "#ffd166", margin: "12px 0 3px", borderLeft: "3px solid #ffd166", paddingLeft: 8 }}>{line.slice(3)}</div>);
    else if (line.startsWith("# ")) out.push(<div key={i} style={{ fontSize: 15, fontWeight: 800, color: "#f2f4ff", margin: "4px 0 6px" }}>{line.slice(2)}</div>);
    else if (/^\s*([-・*]|\d+\.)\s+/.test(line)) out.push(
      <div key={i} style={{ fontSize: 13, color: "#dfe4ff", lineHeight: 1.7, paddingLeft: 14, position: "relative" }}>
        <span style={{ position: "absolute", left: 0, color: "#8b93b8" }}>▸</span>
        {inlineBold(line.replace(/^\s*([-・*]|\d+\.)\s+/, ""), `b${i}`)}
      </div>
    );
    else if (line.trim() === "") out.push(<div key={i} style={{ height: 6 }} />);
    else out.push(<div key={i} style={{ fontSize: 13, color: "#dfe4ff", lineHeight: 1.7 }}>{inlineBold(line, `p${i}`)}</div>);
    i++;
  }
  return <div>{out}</div>;
}

/* きらめき(✦)1つぶんの光。ドット絵の✦の上にこれを重ねると
   「置いてある模様」ではなく「またたく光」に見える */
/* 色の格子→画像(dataURL)。1ドット=1要素のSVGより軽い(高精細の種族は格子が約4倍) */
const IMG_CACHE = new WeakMap();
function gridImage(grid) {
  let url = IMG_CACHE.get(grid);
  if (url) return url;
  const h = grid.length, w = grid[0].length;
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d");
  grid.forEach((row, y) => row.forEach((c, x) => { if (c) { ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1); } }));
  url = cv.toDataURL();
  IMG_CACHE.set(grid, url);
  return url;
}

const GLINT_PATH = "M0,-2.7 L0.7,-0.7 L2.7,0 L0.7,0.7 L0,2.7 L-0.7,0.7 L-2.7,0 L-0.7,-0.7 Z";

/* live: 生きている動き(まばたき・呼吸・鮮度に合わせたしぐさ)を付ける。図鑑カードと詳細だけで使う(一覧表などは止め絵)
   しぐさは研究の鮮度(不変条件3)と同じ区切り: 0-14日=はねる / -45日=ゆれて歩く / -90日=ゆっくり / 90日超=眠る(Zzz)。
   きょう調べた子は♪を出して喜ぶ。株価は関係しない(不変条件5) */
/* box: 図鑑カード用。{cell, w, h} = 1ドットの大きさ(px)と、収める枠。どの種族もドットの粗さがそろい、枠からはみ出さない */
function Creature({ stock, size = 64, sleeping = false, shadow = true, live = false, box = null }) {
  // かざり「まわるほし」: 生きている表示では、止め絵の玉を消した絵(noAura)に、回る玉を重ねる
  const moving = live && !sleeping;
  const { grid, w, h, sparkles } = buildPixels(stock, sleeping, { noAura: moving });
  const blinkGrid = moving ? buildPixels(stock, false, { closed: true, noAura: true }).grid : null;
  const orbs = moving ? (sparkles || []).filter((s) => s.kind === "orbit") : [];
  const tier = live ? (sleeping ? 3 : moveTierOf(stock)) : -1;
  const happy = live && !sleeping && stock.lastResearch === today();
  // 動きの出だしは銘柄ごとにずらす(そろって動くと機械的に見える)
  const phase = live ? (hashStr(String(stock.code || stock.name || "")) % 40) / 10 : 0;
  const glints = sleeping ? [] : (sparkles || []).filter((s) => s.kind !== "orbit");
  // 進化演出の なごり(2026-11)。レア以上の演出を引いた子だけ、生きている表示(図鑑カード・詳細)で さりげなく出す
  const trace = live && !sleeping ? evoFxOf(stock) : null;
  // 幅だけで大きさを決めると、背の高い種族(長い耳・旗など)でカードが縦に伸びる。高さにも上限を設ける
  const dispW = box ? Math.round(w * Math.min(box.cell, box.w / w, box.h / h)) : h / w > 1.15 ? Math.round(size * 1.15 * (w / h)) : size;
  const svg = (
    <svg width={dispW} height={Math.round(dispW * (h / w))} viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges" className={live ? `kzCr kzCr${tier}${happy ? " kzCrHappy" : ""}` : undefined}
      style={{ display: "block", imageRendering: "pixelated", position: "relative", zIndex: 1, overflow: "visible", animationDelay: live ? `-${phase}s` : undefined }}>
      <image href={gridImage(grid)} x="0" y="0" width={w} height={h} style={{ imageRendering: "pixelated" }} />
      {/* まばたき: 目を閉じた絵を重ねて、ときどき一瞬だけ見せる */}
      {blinkGrid && blinkGrid.length === h && (
        <image className="kzCrBlink" href={gridImage(blinkGrid)} x="0" y="0" width={w} height={h}
          style={{ imageRendering: "pixelated", animationDelay: `-${(phase * 1.3).toFixed(1)}s`, animationDuration: `${(3.8 + (phase % 2)).toFixed(1)}s` }} />
      )}
      {/* ✦の位置でまたたく光(オーラ進化・色違い)。位置はsprites.jsが返す */}
      {glints.map((s, i) => (
        <g key={`gl${i}`} transform={`translate(${s.x + 0.5} ${s.y + 0.5})`}>
          <path className="kzGlintGlow" d={GLINT_PATH} fill={s.kind === "shiny" ? "#f0abfc" : s.color || "#ffd166"}
            style={{ animationDelay: `${(i * 0.31).toFixed(2)}s`, animationDuration: `${(2.0 + (i % 3) * 0.4).toFixed(2)}s` }} />
          <path className="kzGlint" d={GLINT_PATH} fill="#ffffff"
            style={{ animationDelay: `${(i * 0.31).toFixed(2)}s`, animationDuration: `${(2.0 + (i % 3) * 0.4).toFixed(2)}s` }} />
        </g>
      ))}
    </svg>
  );
  // HD-2D風の足元の落とし影(柔らかい楕円)。地面に立っている立体感を出す
  const withShadow = (
    <div style={{ position: "relative", display: "inline-block" }}>
      {shadow && (
        <div style={{
          position: "absolute", left: "12%", right: "12%", bottom: "-4%", height: "14%",
          background: "radial-gradient(ellipse at center, rgba(0,0,0,.42) 0%, rgba(0,0,0,0) 68%)",
          zIndex: 0, pointerEvents: "none",
        }} />
      )}
      {svg}
      {tier === 3 && <span className="kzCrZzz" style={{ position: "absolute", right: "-6%", top: "-8%", zIndex: 2, fontFamily: "'DotGothic16', monospace", fontSize: Math.max(9, size * 0.2), color: "#a5b4fc", pointerEvents: "none" }}>z</span>}
      {orbs.map((o, i) => <Orbiter key={`ob${i}`} color={o.color} size={size} delay={phase + (i * ORBIT_SEC) / orbs.length} />)}
      {trace && <FxTrace kind={trace} size={size} delay={phase} />}
      {happy && <span className="kzCrNote" style={{ position: "absolute", right: "-4%", top: "-10%", zIndex: 2, fontSize: Math.max(10, size * 0.22), color: "#ffd166", pointerEvents: "none" }}>♪</span>}
    </div>
  );
  const traced = trace && TRACE_GLOW[trace] ? <div className={TRACE_GLOW[trace]} style={{ display: "inline-block", animationDelay: `-${(phase * 1.7).toFixed(1)}s` }}>{withShadow}</div> : withShadow;
  if (!stock.shiny) return traced;
  // 色違いはきらめきのオーラをまとう(動きを減らす設定では@media側でアニメ停止)
  return <div style={{ animation: "kzShiny 2.2s ease-in-out infinite", display: "inline-block" }}>{traced}</div>;
}

/* かざり「まわるほし」の回る玉。横(kzOrbX)と縦(kzOrbY)の往復を1/4周期ずらして だ円の軌道にし、
   奥を回るあいだは体の後ろ(z-index 0)、手前では前(2)に出す。CSSは KabuDex.jsx */
const ORBIT_SEC = 4.8;
function Orbiter({ color, size, delay }) {
  const px = Math.max(8, size * 0.16);
  const d = (k = 0) => `-${(delay + k).toFixed(2)}s`;
  return (
    <span className="kzOrbX" style={{ position: "absolute", left: "50%", top: "46%", width: 0, height: 0, pointerEvents: "none", animationDelay: `${d()}, ${d()}`, "--R": `${Math.max(48, size) * 0.62}px` }}>
      <span className="kzOrbY" style={{ position: "absolute", animationDelay: d(ORBIT_SEC / 4), "--r": `${Math.max(48, size) * 0.2}px` }}>
        <svg viewBox="0 0 4 4" width={px} height={px} shapeRendering="crispEdges" style={{ display: "block", margin: `${-px / 2}px 0 0 ${-px / 2}px`, filter: `drop-shadow(0 0 2px ${color})` }}>
          <path d="M1,0h2v1h1v2h-1v1h-2v-1h-1v-2h1z" fill={color} />
          <rect x="1" y="1" width="1" height="1" fill="#ffffff" />
          <path d="M3,2h1v1h-1v1h-2v-1h2z" fill="#00000044" />
        </svg>
      </span>
    </span>
  );
}

/* なごりの光(体のまわり)。CSSは KabuDex.jsx の kzTr* */
const TRACE_GLOW = { inazuma: "kzTrZap", ougon: "kzTrGold" };
/* なごりの飾り(2026-11 描き直し。オーナー指摘「いなずまなどは、ほぼ分からない」):
   ⚠ 光のふちどり(drop-shadow)だけ・1文字の記号1つだけでは、何の なごり か伝わらなかった。
   「ひと目でそれと分かる形」を描き、数秒おきに はっきり出す(稲妻=ぎざぎざの形、流れ星=尾を引く星、虹=弧) */
const BOLT = "M7,0 L1,9 L5,9 L3,16 L11,6 L6.5,6 L9,0 Z";
const PETAL = "M5,0 C9,3 9,8 5,10 C1,8 1,3 5,0 Z";
function FxTrace({ kind, size, delay }) {
  const u = Math.max(48, size) / 100; // 大きさの単位(クリーチャーの幅に比例)
  const d = (k = 0) => `-${(delay * 1.7 + k).toFixed(1)}s`;
  const abs = { position: "absolute", zIndex: 2, pointerEvents: "none" };
  if (kind === "inazuma") return (
    <>
      {[{ left: "-14%", top: "2%", r: -12, k: 0 }, { right: "-14%", top: "18%", r: 14, k: 0.12 }].map((b, i) => (
        <svg key={i} className="kzTrBolt" viewBox="0 0 12 16" width={26 * u} height={35 * u}
          style={{ ...abs, left: b.left, right: b.right, top: b.top, overflow: "visible", animationDelay: d(b.k), "--r": `${b.r}deg` }}>
          <path d={BOLT} fill="#fde047" stroke="#ffffff" strokeWidth="0.9" strokeLinejoin="round" style={{ filter: "drop-shadow(0 0 3px #facc15)" }} />
        </svg>
      ))}
    </>
  );
  if (kind === "ryusei") return (
    <span className="kzTrStar" style={{ ...abs, right: "-18%", top: "-14%", display: "inline-flex", alignItems: "center", animationDelay: d() }}>
      <span style={{ fontSize: 22 * u, lineHeight: 1, color: "#fffbe6", textShadow: "0 0 6px #fde68a, 0 0 10px #fde68a" }}>★</span>
      <span style={{ width: 46 * u, height: Math.max(2, 4 * u), borderRadius: 4, marginLeft: -2, background: "linear-gradient(90deg, #fde68aee, #bae6fd88 55%, transparent)" }} />
    </span>
  );
  if (kind === "sakura") return (
    <>
      {[{ left: "2%", k: 0, s: 1 }, { left: "44%", k: 1.7, s: 0.8 }, { left: "80%", k: 3.1, s: 0.95 }].map((p, i) => (
        <svg key={i} className="kzTrPetal" viewBox="0 0 10 10" width={15 * u * p.s} height={15 * u * p.s}
          style={{ ...abs, left: p.left, top: "-10%", overflow: "visible", animationDelay: d(p.k), "--fall": `${Math.max(48, size) * 1.05}px` }}>
          <path d={PETAL} fill="#f9a8d4" stroke="#fff1f2" strokeWidth="0.7" />
        </svg>
      ))}
    </>
  );
  if (kind === "shabon") return (
    <>
      {[{ left: "4%", k: 0, s: 1.15 }, { left: "62%", k: 1.4, s: 0.8 }, { left: "86%", k: 2.9, s: 1 }].map((b, i) => (
        <span key={i} className="kzTrBubble" style={{ ...abs, left: b.left, bottom: "0%", width: 16 * u * b.s, height: 16 * u * b.s, borderRadius: "50%", border: "1.5px solid #e0f2feee",
          background: "radial-gradient(circle at 32% 30%, #ffffff 0 16%, #a5f3fc55 34%, #e9d5ff66 72%, #a5f3fc99 100%)", animationDelay: d(b.k), "--rise": `${Math.max(48, size) * 0.78}px` }} />
      ))}
    </>
  );
  if (kind === "niji") return (
    // 頭の上にかかる小さな虹(5色の弧)。体の後ろ(zIndex 0)。⚠ 出しっぱなしは印象が強すぎた(オーナー指摘)——
    // ふだんは何も無く、ときどき(約9秒に1回・2秒ほど)ふわっとかかって消える
    <svg className="kzTrRainbow" viewBox="0 0 100 56" style={{ ...abs, zIndex: 0, left: "-10%", bottom: "38%", width: "120%", overflow: "visible", animationDelay: d() }}>
      {["#f87171", "#fbbf24", "#4ade80", "#60a5fa", "#c084fc"].map((c, i) => (
        <path key={c} d={`M${6 + i * 5},56 A${44 - i * 5},${44 - i * 5} 0 0 1 ${94 - i * 5},56`} fill="none" stroke={c} strokeWidth="5" strokeOpacity="0.85" />
      ))}
    </svg>
  );
  if (kind === "ougon") return (
    <>
      {[{ left: "-6%", top: "6%", k: 0, s: 1 }, { left: "86%", top: "30%", k: 1.1, s: 0.75 }, { left: "30%", top: "-14%", k: 2.2, s: 0.85 }].map((g, i) => (
        <svg key={i} className="kzTrGlint" viewBox="-3 -3 6 6" width={20 * u * g.s} height={20 * u * g.s} style={{ ...abs, left: g.left, top: g.top, overflow: "visible", animationDelay: d(g.k) }}>
          <path d={GLINT_PATH} fill="#fff7d6" style={{ filter: "drop-shadow(0 0 2px #ffd166)" }} />
        </svg>
      ))}
    </>
  );
  /* ---- 2026-12末 追加の14種類 ---- */
  const H = Math.max(48, size), px = (w, h) => ({ width: w * u, height: h * u });
  // ふる・のぼる・はじける物(同じ動きの使い回し)。items = [左の位置%, ずらす秒, 大きさ, 絵]
  const move = (cls, items, w, vb, extra = {}) => items.map(([left, k, s2, art], i) => (
    <svg key={i} className={cls} viewBox={vb} {...px(w * s2, w * s2)} style={{ ...abs, left: `${left}%`, overflow: "visible", animationDelay: d(k), "--fall": `${H * 1.05}px`, "--rise": `${H * 0.72}px`, ...extra, ...(extra.dx ? { "--dx": `${extra.dx[i] * u}px` } : {}) }}>{art}</svg>
  ));
  // うしろ(足もと)に ときどき ふわっと現れて消える物
  const show = (vb, style, art) => <svg className="kzTrRainbow" viewBox={vb} style={{ ...abs, zIndex: 0, overflow: "visible", animationDelay: d(), ...style }}>{art}</svg>;
  const spin = (sec, cx, cy, art, rev) => <g>{art}<animateTransform attributeName="transform" type="rotate" from={`${rev ? 360 : 0} ${cx} ${cy}`} to={`${rev ? 0 : 360} ${cx} ${cy}`} dur={`${sec}s`} repeatCount="indefinite" /></g>;
  if (kind === "hanabi") return [[-16, -14, 0, 1.1, "#ff7b7b", "#ffe26b"], [78, -22, 1.3, 1.25, "#7fd4ff", "#ffffff"], [84, 34, 2.5, 0.85, "#c77dff", "#ffd166"]].map(([l, t2, k, s2, a, b], i) => (
    <svg key={i} className="kzTrBurst" viewBox="-20 -20 40 40" {...px(44 * s2, 44 * s2)} style={{ ...abs, left: `${l}%`, top: `${t2}%`, overflow: "visible", animationDelay: d(k) }}>
      {Array.from({ length: 12 }, (_, j) => <g key={j} transform={`rotate(${j * 30})`}><path d="M0,-6 L0,-14" stroke={j % 2 ? a : b} strokeWidth="1.8" strokeLinecap="round" /><circle cx="0" cy="-17.5" r="1.7" fill={j % 2 ? b : a} /></g>)}
    </svg>
  ));
  if (kind === "yuki") { const f = <g stroke="#eaf6ff" strokeWidth="1.3" strokeLinecap="round" fill="none">{[0, 60, 120].map((q) => <path key={q} transform={`rotate(${q} 8 8)`} d="M8,1 L8,15 M5.6,2.8 L8,5 L10.4,2.8 M5.6,13.2 L8,11 L10.4,13.2" />)}</g>; return move("kzTrPetal", [[0, 0, 1.1, f], [46, 1.7, 0.8, f], [84, 3.2, 1, f]], 19, "0 0 16 16", { top: "-12%", filter: "drop-shadow(0 0 2px #7fc8ff)" }); }
  if (kind === "momiji") { const L = (c) => <path d="M8,0 L9.6,4 L13,2.6 L12,6 L16,7 L12.4,9 L13.4,12 L9.4,10.8 L8.6,16 L7.4,16 L6.6,10.8 L2.6,12 L3.6,9 L0,7 L4,6 L3,2.6 L6.4,4 Z" fill={c} stroke="#7a2412" strokeWidth=".7" />; return move("kzTrPetal", [[0, 0, 1, L("#e5482f")], [44, 1.6, 0.85, L("#ffb52e")], [82, 3.1, 1.05, L("#f0701f")]], 17, "0 0 16 16", { top: "-10%" }); }
  if (kind === "onpu") { const N = (c, two) => <g fill={c} stroke="#17131f" strokeWidth=".6"><ellipse cx="4" cy="13" rx="3.2" ry="2.4" /><path d={two ? "M6,13 L6,2 L15,1 L15,11 L13.4,11 L13.4,4.4 L7.6,5 L7.6,13 Z" : "M6,13 L6,1 C10,2 12,4 11,8 C10,5.6 8.6,5 7.6,5 L7.6,13 Z"} />{two && <ellipse cx="11.6" cy="11.4" rx="3" ry="2.3" />}</g>; return move("kzTrBubble", [[-4, 0, 1, N("#ff8fcf", true)], [48, 1.5, 0.85, N("#7fdcff")], [84, 2.9, 1, N("#ffe26b", true)]], 19, "0 0 16 16", { bottom: "4%" }); }
  if (kind === "kusudama") return move("kzTrPetal", [[-2, 0, 1, "#ff7b7b"], [20, 2.4, 0.9, "#ffe26b"], [42, 1.1, 1, "#7fd4ff"], [64, 3.4, 0.9, "#8ff0a4"], [86, 0.6, 1.05, "#d29bff"]].map(([l, k, s2, c], i) => [l, k, s2, i % 2 ? <path key="p" d="M1,2 q3,3 0,6 q-2,3 1,6" fill="none" stroke={c} strokeWidth="2.4" strokeLinecap="round" /> : <rect key="p" x="1" y="4" width="9" height="6" fill={c} />]), 12, "0 0 12 16", { top: "-12%" });
  if (kind === "uzushio") return (<>
    <svg className="kzTrWave" viewBox="0 0 120 20" style={{ ...abs, left: "-14%", bottom: "-9%", width: "128%", overflow: "visible", animationDelay: d() }}><path d="M0,10 q7.5,-9 15,0 t15,0 t15,0 t15,0 t15,0 t15,0 t15,0 t15,0" fill="none" stroke="#7fd4ff" strokeWidth="4" strokeLinecap="round" /><path d="M6,16 q7.5,-8 15,0 t15,0 t15,0 t15,0 t15,0 t15,0 t15,0" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" /></svg>
    {move("kzTrPop", [[4, 0, 1], [48, 1.2, 0.8], [84, 2.2, 1]].map((x) => [...x, <path key="p" d="M5,0 C9,6 10,8 10,10.5 A5,5 0 0 1 0,10.5 C0,8 1,6 5,0 Z" fill="#7fd4ff" stroke="#e6f7ff" strokeWidth="1" />]), 11, "0 0 10 16", { bottom: "0%", dx: [-14, 8, 14] })}
  </>);
  if (kind === "takara") { const G = (a, b) => <g><path d="M3,2 L13,2 L16,6.4 L8,15 L0,6.4 Z" fill={a} stroke="#1a1020" strokeWidth="1" /><path d="M8,15 L16,6.4 L10.6,6.4 Z" fill={b} /><path d="M3,2 L5.4,6.4 L0,6.4 Z M6,3 L9,3 L8,6 Z" fill="#ffffffcc" /></g>; return move("kzTrPop", [[8, 0, 1, G("#ff5d7a", "#a81e44")], [40, 0.9, 1.1, G("#4fc3ff", "#1d63b8")], [72, 1.9, 0.95, G("#5de07a", "#1c7f45")], [50, 2.8, 0.9, G("#ffd166", "#b8801f")]], 17, "0 0 16 16", { bottom: "0%", dx: [-22, 10, 22, -10] }); }
  if (kind === "ginga") return show("0 0 120 120", { left: "-32%", bottom: "-34%", width: "164%" }, <g transform="translate(60 60) scale(1 .72) translate(-60 -60)">{spin(14, 60, 60, [0, 120, 240].map((q) => <g key={q} transform={`rotate(${q} 60 60)`}>{Array.from({ length: 16 }, (_, j) => { const w = j * 0.24, r = 10 + j * 3; return <circle key={j} cx={60 + Math.cos(w) * r} cy={60 + Math.sin(w) * r} r={3.4 - j * 0.12} fill={["#ffd9f2", "#ff9ed8", "#9db7ff", "#7fe6ff"][j % 4]} />; })}</g>))}<circle cx="60" cy="60" r="12" fill="#fff3c4" opacity=".7" /></g>);
  if (kind === "gorai") return show("0 0 120 120", { left: "-14%", bottom: "-22%", width: "128%" }, <>{spin(40, 60, 60, Array.from({ length: 12 }, (_, j) => <path key={j} transform={`rotate(${j * 30} 60 60)`} d="M56,20 L64,20 L70,-4 L50,-4 Z" fill={j % 2 ? "#ffd166" : "#ff8a5c"} opacity=".75" />))}<circle cx="60" cy="60" r="38" fill="#ff5a3c" /><circle cx="60" cy="60" r="32" fill="#ff8a4c" /></>);
  if (kind === "tokei") return show("0 0 120 120", { left: "-20%", bottom: "-18%", width: "140%" }, <><circle cx="60" cy="60" r="55" fill="#1c2348" stroke="#ffd166" strokeWidth="6" />{Array.from({ length: 12 }, (_, j) => <rect key={j} transform={`rotate(${j * 30} 60 60)`} x={j % 3 ? 59 : 57.5} y="11" width={j % 3 ? 2 : 5} height={j % 3 ? 6 : 9} fill="#fff3c4" />)}{spin(6, 60, 60, <rect x="58" y="18" width="4" height="46" fill="#fff3c4" />)}{spin(30, 60, 60, <rect x="57" y="32" width="6" height="32" fill="#ffd166" />)}<circle cx="60" cy="60" r="5" fill="#ffd166" /></>);
  if (kind === "mahou") return show("0 0 120 44", { left: "-24%", bottom: "-16%", width: "148%" }, <g transform="translate(60 22) scale(1 .34)" fill="none">{[["#c77dff", 56, 3], ["#c77dff", 47, 1.6], ["#7fe6ff", 24, 2]].map(([c, r, w]) => <circle key={r} r={r} stroke={c} strokeWidth={w} />)}{spin(9, 0, 0, <><path d="M0,-47 L40.7,23.5 L-40.7,23.5 Z M0,47 L40.7,-23.5 L-40.7,-23.5 Z" stroke="#7fe6ff" strokeWidth="2.4" />{Array.from({ length: 12 }, (_, j) => <circle key={j} cx={Math.cos(j * 0.5236) * 51.5} cy={Math.sin(j * 0.5236) * 51.5} r="2.6" fill="#ffffff" />)}</>)}</g>);
  if (kind === "houou") { const cols = ["#ff5d5d", "#ff9d3d", "#ffe04a", "#5de07a", "#4fc3ff", "#8b7dff", "#d08bff"]; return show("0 0 160 110", { left: "-38%", bottom: "-22%", width: "176%" }, [-1, 1].map((f) => <g key={f} transform={`translate(80 62) scale(${f} 1)`}>{cols.map((c, j) => <g key={c} transform={`rotate(${-68 + j * 17})`}><path d={`M6,0 C24,-9 ${62 - j * 3},-8 ${74 - j * 4},0 C${62 - j * 3},7 24,8 6,0 Z`} fill="#ff8f3d" stroke="#8a2a10" strokeWidth=".8" /><path d={`M${50 - j * 3},-4.4 C${60 - j * 3},-5 ${68 - j * 4},-3 ${74 - j * 4},0 C${68 - j * 4},3 ${60 - j * 3},4.6 ${50 - j * 3},4.6 Z`} fill={c} /></g>)}</g>)); }
  if (kind === "tenkuu") return (<>
    {show("0 0 100 130", { left: "10%", bottom: "-4%", width: "80%" }, <><path d="M34,0 L66,0 L98,130 L2,130 Z" fill="#fff6c8" opacity=".5" /><path d="M44,0 L56,0 L74,130 L26,130 Z" fill="#ffffff" opacity=".55" /></>)}
    {move("kzTrPetal", [[4, 0, 1], [70, 2.4, 0.9]].map((x) => [...x, <path key="p" d="M1,15 C1,8 5,1 14,0 C14,7 10,12 3,13 L1,16 Z" fill="#ffffff" stroke="#b9c6e8" strokeWidth=".8" />]), 17, "0 0 16 16", { top: "-14%" })}
  </>);
  if (kind === "ryujin") return (
    <svg className="kzTrFly" viewBox="0 0 90 30" style={{ ...abs, left: "-6%", top: "-22%", width: "112%", overflow: "visible", animationDelay: d() }}>
      <path d="M84,16 q-7,-11 -15,-2 t-15,1 t-15,-1 t-15,1" fill="none" stroke="#0e3b2a" strokeWidth="9.6" strokeLinecap="round" /><path d="M84,16 q-7,-11 -15,-2 t-15,1 t-15,-1 t-15,1" fill="none" stroke="#3dbb7c" strokeWidth="7" strokeLinecap="round" /><path d="M84,17.6 q-7,-11 -15,-2 t-15,1 t-15,-1 t-15,1" fill="none" stroke="#e9f2b0" strokeWidth="2" strokeDasharray="3 2.4" />
      <g stroke="#0e3b2a" strokeWidth="1"><path d="M27,2 L24,9 M20,0 L19,9" stroke="#ffd166" strokeWidth="2.6" strokeLinecap="round" /><path d="M30,8 C24,5 14,7 9,12 L1,14 L4,19 L12,20 L10,23 L20,24 C28,23 32,18 30,8 Z" fill="#3dbb7c" /><path d="M3,17.5 L14,19" stroke="#ffffff" strokeWidth="1.6" /><circle cx="17" cy="12.6" r="2.2" fill="#ffffff" /><circle cx="16.4" cy="12.8" r="1.1" fill="#17131f" stroke="none" /></g>
    </svg>
  );
  return null;
}

/* 3D用: canvasテクスチャ(名前ラベル・💤入り)を生成 */

function RarityBadge({ rarity, size = 14 }) {
  const r = RARITIES.find((x) => x.key === rarity) || RARITIES[0];
  return (
    <span style={{ fontFamily: "'DotGothic16', monospace", fontWeight: 700, fontSize: size, color: r.color, textShadow: r.glow === "none" ? "none" : r.glow, letterSpacing: 1 }}>
      {r.label}
    </span>
  );
}

function TypeChip({ typeKey, small }) {
  const t = TYPES[typeKey] || TYPES.metal;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, background: t.dark, color: t.color, border: `1px solid ${t.color}55`, borderRadius: 999, padding: small ? "1px 8px" : "3px 10px", fontSize: small ? 10 : 12, fontWeight: 700, whiteSpace: "nowrap" }}>
      <span>{t.icon}</span>{t.label}
    </span>
  );
}

function StatusBadge({ status }) {
  const s = STATUSES[status] || STATUSES.watch;
  return <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: s.color, fontSize: 12, fontWeight: 700 }}>{s.icon} {s.label}</span>;
}

function Gauge({ value, max, color }) {
  const pct = Math.min(100, Math.round((value / Math.max(1, max)) * 100));
  return (
    <div style={{ background: "#1a1f33", borderRadius: 999, height: 8, overflow: "hidden", border: "1px solid #2a3050" }}>
      <div style={{ width: `${pct}%`, height: "100%", borderRadius: 999, background: `linear-gradient(90deg, ${color}88, ${color})`, transition: "width .5s ease" }} />
    </div>
  );
}

const btnStyle = (color) => ({
  all: "unset", cursor: "pointer", border: `1.5px solid ${color}88`, color,
  borderRadius: 10, padding: "8px 14px", fontSize: 13, fontWeight: 700,
});

/* ---- 押し込めるボタン ----
   立体的に浮いていて、押すと沈む(:activeはCSS側の .kzBtn で処理)。
   選択中は「押し込まれたまま」になり、いまどれを選んでいるかが姿勢で分かる。
   色はボタンの主色。押し込みの深さ(3px)はCSSと合わせてある。
   ⚠ ここに all:"unset" を書かないこと。インラインのほうが強いので .kzBtn の
     box-shadow / transform / :active が丸ごと消える(リセットはCSS側の .kzBtn が担当) */
function PressButton({ color = "#8b93b8", active = false, filled = false, onClick, title, style, children }) {
  const base = filled ? color : "transparent";
  return (
    <button
      type="button" onClick={onClick} title={title}
      className={`kzBtn${active ? " kzBtnOn" : ""}`}
      style={{
        display: "flex", gap: 6,
        whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
        border: `1.5px solid ${active ? color : `${color}77`}`,
        background: filled ? base : active ? `${color}26` : `${color}0f`,
        color: filled ? "#1b1200" : color,
        // 沈み込みの土台。押すとこの影が縮む
        "--kzBtnShadow": active ? `${color}55` : `${color}44`,
        ...style,
      }}
    >
      {children}
    </button>
  );
}

/* 裏の画面(図鑑)のスクロールを止める。開いているOverlayの数を数え、最後の1つが閉じたら戻す
   (オーナー指摘「詳細をスクロールしてもホームの画面のほうが動く」)。
   ⚠ body を position:fixed にする方式は、iPhoneで画面の下が帯状に塗りつぶされた(オーナー指摘)ので使わない——
   html と body の overflow を止め、Overlay 自身の overscroll-behavior:contain で端のスクロールを裏へ渡さない */
let lockCount = 0;
const lockScroll = () => {
  if (typeof document === "undefined" || lockCount++ > 0) return;
  document.documentElement.style.overflow = "hidden";
  document.body.style.overflow = "hidden";
  document.documentElement.classList.add("kzLocked"); // 裏の図鑑カードの演出を止める(重さ対策)
};
const unlockScroll = () => {
  if (typeof document === "undefined" || lockCount === 0 || --lockCount > 0) return;
  document.documentElement.style.overflow = "";
  document.body.style.overflow = "";
  document.documentElement.classList.remove("kzLocked");
};

function Overlay({ onClose, children, z = 50 }) {
  useEffect(() => { lockScroll(); return unlockScroll; }, []);
  return (
    // ⚠ iPhoneの画面上端(時計・電池の帯)の下は、iOSがぼかしをかける(ホーム画面アプリ・viewport-fit=cover)。
    //   中身がそこへ入らないよう、上下に端末の安全域(safe-area)ぶんの余白を取る(2026-11・オーナー指摘「上の方がボヤけて見づらい・押しづらい」)
    <div data-overlay onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(5,7,18,.82)", backdropFilter: "blur(4px)", zIndex: z, display: "flex", justifyContent: "center", alignItems: "flex-start", overflowY: "auto",
      overscrollBehavior: "contain", WebkitOverflowScrolling: "touch", // 端まで行ってもスクロールを裏の画面へ渡さない
      padding: "calc(env(safe-area-inset-top, 0px) + 14px) 12px calc(env(safe-area-inset-bottom, 0px) + 24px)" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: "min(580px, 100%)" }}>{children}</div>
    </div>
  );
}

function FilterChip({ active, onClick, color, children }) {
  return (
    <button onClick={onClick} className={`kzBtn kzChip${active ? " kzBtnOn" : ""}`} style={{
      padding: "5px 12px", borderRadius: 999,
      border: `1.5px solid ${active ? color : "#252b48"}`,
      background: active ? `${color}26` : "#ffffff08",
      color: active ? color : "#6b7394", fontSize: 12, fontWeight: 700,
      whiteSpace: "nowrap", "--kzBtnShadow": active ? `${color}55` : "#00000066",
    }}>
      {children}
    </button>
  );
}

/* 枠の幅に収まるよう、長い数字だけ自動で小さくする文字(2026-12・オーナー指摘「数値のはみ出し」)。
   max = ふだんの大きさ(px)。文字の幅を多めに見積もり、枠の幅(cqw)から大きさを決める。
   ⚠ 株数・株価の桁はオーナーごとに違う。枠の中の金額には、決め打ちの fontSize ではなくこれを使うこと */
// 等幅の文字(ドット文字と、読み込み前の代わりの文字)は「,」も数字と同じ幅
const emOf = (t, mono) => [...String(t)].reduce((a, c) => a + (!mono && /[,.:]/.test(c) ? 0.32 : /[\x20-\x7e]/.test(c) ? 0.635 : /\p{Extended_Pictographic}/u.test(c) ? 1.45 : 1.02), 0);
function Fit({ children, max = 15, style }) {
  const t = Array.isArray(children) ? children.join("") : String(children ?? "");
  return (
    <span data-fit style={{ display: "block", containerType: "inline-size", minWidth: 0, height: Math.round(max * 1.45), lineHeight: `${Math.round(max * 1.45)}px` /* 円とドルで使う字が変わっても、行の高さを変えない */ }}>
      <span style={{ ...style, display: "inline-block", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", fontSize: `min(${max}px, calc(100cqw / ${Math.max(1, emOf(t, /mono/.test((style && style.fontFamily) || ""))).toFixed(2)}))` }}>{t}</span>
    </span>
  );
}

/* 「？」を押すと開く説明(2026-12): 計算のしかた・見方はここにしまう。
   ⚠ 「売買の推奨ではない」「株価は遅延」などの断り書きはしまわず、外に出しておくこと(オーナーと確認済み) */
function Help({ label = "見方", children, style }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ fontSize: 10.5, color: "#8b93b8", lineHeight: 1.7, ...style }}>
      <button onClick={(e) => { e.stopPropagation(); setOpen(!open); }} aria-expanded={open} style={{ all: "unset", cursor: "pointer", color: "#8b93b8", fontSize: 10.5, padding: "3px 0" }}>
        <span style={{ display: "inline-block", width: 14, height: 14, lineHeight: "14px", textAlign: "center", borderRadius: "50%", border: "1px solid #4a5480", fontSize: 10.5, marginRight: 5 }}>？</span>{label}{open ? " ▲" : ""}
      </button>
      {open && <div style={{ background: "#0b0e1d", borderRadius: 8, padding: "7px 10px", marginTop: 2 }}>{children}</div>}
    </div>
  );
}

const pageStyle = {
  minHeight: "100vh",
  paddingTop: "env(safe-area-inset-top, 0px)", // iPhoneの時計・電池の帯の下(iOSがぼかす所)に中身を置かない
  background: "radial-gradient(1200px 600px at 70% -10%, #1c1445 0%, #0a0d1c 55%) #0a0d1c",
  color: "#eef1ff",
  fontFamily: "'Hiragino Kaku Gothic ProN', 'Noto Sans JP', 'Yu Gothic', sans-serif",
};

export { inlineBold, MdView, gridImage, Creature, RarityBadge, TypeChip, StatusBadge, Gauge, btnStyle, PressButton, Overlay, FilterChip, Fit, Help, pageStyle };
