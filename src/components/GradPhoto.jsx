/* 📷 卒業の記念写真(アルバム・2026-12)
   タイプの風景(夕方)の中で、育った研究所の前に立つ1枚。リリースした月の季節(冬なら屋根に雪)で写る。
   1枚の画像にして覚えておくので、動かない・開き直しても同じ写真になる。
   ⚠ 損益は写真に写さない(ボロ家にしない・大きさも変えない)。記念写真であって成績表ではない */
import { useState, useEffect, useRef } from "react";
import { buildPixels } from "../lib/sprites.js";
import { sceneCanvas } from "../lib/scenery.js";
import { renderBuilding } from "./buildArt.js";
import { seasonOf } from "./Ranch.jsx";
import { TYPES } from "../data/constants.js";
import { calcLevel, stageOf } from "../lib/stock.js";
import { specialsVersion } from "../lib/specials.js";
import { daysBetween } from "../lib/trade.js";
import { hashStr } from "../lib/util.js";

const W = 240, H = 170;
const cache = new Map();

function takePhoto(stock) {
  const stage = stageOf(calcLevel(stock)).no, month = Number(String(stock.soldAt || "").slice(5, 7)) || 4;
  const cv = document.createElement("canvas"), K = 2; // 2倍の細かさで現像する(4倍密度のクリーチャーがつぶれないように)
  cv.width = W * K; cv.height = H * K;
  const g = cv.getContext("2d"); g.scale(K, K);
  g.imageSmoothingEnabled = false;
  g.drawImage(sceneCanvas(stock.type, "dusk"), 0, 0, 96, 68, 0, 0, W, H);
  const b = renderBuilding({ stage, accentHex: (TYPES[stock.type] || TYPES.metal).color, phase: "dusk", season: seasonOf(month), f: 1, condition: "normal", code: stock.code || stock.id });
  // 大きい御殿は写真に収まるように縮める(縮めるときだけなめらかに)
  const k = Math.min(1.25, 128 / (b.anchorY - b.topY), 190 / b.cv.width);
  g.imageSmoothingEnabled = k < 1;
  const footY = 146;
  g.drawImage(b.cv, Math.round(W * 0.4 - b.cv.width * k * 0.5), Math.round(footY - b.anchorY * k), Math.round(b.cv.width * k), Math.round(b.cv.height * k));
  g.imageSmoothingEnabled = false;
  const { grid, w, h, hd } = buildPixels(stock, false);
  const s = hd ? 74 / Math.max(w, h) : w > 40 ? Math.min(1, 74 / Math.max(w, h)) : Math.max(1, Math.round(66 / Math.max(w, h) * 2) / 2);
  const cx = W * 0.7, cy = 160;
  g.fillStyle = "rgba(20,10,25,.38)"; g.beginPath(); g.ellipse(cx, cy - 1, w * s * 0.42, 5, 0, 0, 6.29); g.fill();
  const one = document.createElement("canvas"); one.width = w; one.height = h;
  const o = one.getContext("2d");
  grid.forEach((row, y) => row.forEach((c, x) => { if (c) { o.fillStyle = c; o.fillRect(x, y, 1, 1); } }));
  g.imageSmoothingEnabled = hd; g.imageSmoothingQuality = "high";
  g.drawImage(one, Math.round(cx - (w * s) / 2), Math.round(cy - h * s), Math.round(w * s), Math.round(h * s));
  // 古い写真のような、あたたかい色とふちの暗さ
  g.fillStyle = "rgba(255,190,110,.10)"; g.fillRect(0, 0, W, H);
  const v = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.66);
  v.addColorStop(0, "rgba(40,15,30,0)"); v.addColorStop(1, "rgba(40,15,30,.42)");
  g.fillStyle = v; g.fillRect(0, 0, W, H);
  return cv.toDataURL("image/png");
}

const mono = "'DotGothic16', monospace";
export function GradPhoto({ stock }) {
  const key = [stock.id, stock.code, stock.type, stageOf(calcLevel(stock)).no, stock.soldAt, stock.evoPattern, stock.special, stock.shiny, specialsVersion()].join("|");
  const [url, setUrl] = useState(cache.get(key) || "");
  const ref = useRef(null);
  useEffect(() => {
    if (cache.has(key)) { setUrl(cache.get(key)); return undefined; }
    // 画面に近づいた写真から現像する(卒業生が多くても、開いたときに固まらない)
    let t = 0;
    const make = () => { t = setTimeout(() => { if (!cache.has(key)) cache.set(key, takePhoto(stock)); setUrl(cache.get(key)); }, 30); };
    if (typeof IntersectionObserver === "undefined") { make(); return () => clearTimeout(t); }
    const io = new IntersectionObserver((en) => { if (en.some((e) => e.isIntersecting)) { io.disconnect(); make(); } }, { rootMargin: "300px 0px" });
    io.observe(ref.current);
    return () => { io.disconnect(); clearTimeout(t); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const seed = hashStr(String(stock.id || stock.code));
  const tilt = ((seed % 5) - 2) * 0.7 || 0.8;
  const days = daysBetween(stock.buyDate, stock.soldAt);
  const corner = (pos, rot) => <span key={rot} style={{ position: "absolute", width: 0, height: 0, borderTop: "20px solid #17121d", borderRight: "20px solid transparent", filter: "drop-shadow(0 1px 1px rgba(0,0,0,.4))", transform: `rotate(${rot}deg)`, ...pos }} />;
  return (
    <div ref={ref} data-photo={url ? "ready" : "wait"} style={{ position: "relative", width: "min(290px, 94%)", margin: "0 auto", transform: `rotate(${tilt}deg)` }}>
      <div style={{ background: "linear-gradient(170deg, #fbf5e6, #efe4cc)", padding: "9px 9px 7px", borderRadius: 3, boxShadow: "0 8px 20px rgba(0,0,0,.5), 0 1px 2px rgba(0,0,0,.4)" }}>
        <div style={{ aspectRatio: `${W} / ${H}`, background: "#3d3145", overflow: "hidden", boxShadow: "inset 0 0 0 1px rgba(60,30,30,.35)" }}>
          {url && <img src={url} alt={`${stock.name}の卒業写真`} style={{ display: "block", width: "100%", height: "100%", imageRendering: "pixelated" }} />}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontFamily: mono, fontSize: 12, color: "#5c4638", padding: "7px 14px 2px" }}>
          <span>{stock.soldAt ? stock.soldAt.split("-").map(Number).join(".") : "日付なし"} そつぎょう</span>
          {days !== null && <span>{days}日いっしょ</span>}
        </div>
      </div>
      {[corner({ top: -4, left: -4 }, 0), corner({ top: -4, right: -4 }, 90), corner({ bottom: -4, right: -4 }, 180), corner({ bottom: -4, left: -4 }, 270)]}
    </div>
  );
}
