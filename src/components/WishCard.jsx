/* 🎯 今日のおねがい と スタンプ帳(図鑑の「🌱 今日の研究」の中)。しくみは lib/wish.js */
import { Creature } from "./ui.jsx";
import { wishText } from "../lib/wish.js";
const mono = "'DotGothic16', monospace";
const COL = "#4ade80";

export function WishCard({ wish, stock, done, stamps, births = [], onOpen, onCheck }) {
  const n = stamps.length, page = Math.max(1, Math.ceil(n / 10)), on = n === 0 ? 0 : ((n - 1) % 10) + 1;
  return (
    <div data-wish style={{ background: "#0e1122", border: "1.5px solid #252b48", borderRadius: 12, padding: "11px 13px", marginBottom: 8 }}>
      {births.map((b) => <div key={b.stock.id} style={{ fontSize: 12, color: "#fbcfe8", marginBottom: 8 }}>🎂 今日で <b>{b.stock.name}</b> とであって{b.years}年！</div>)}
      {stock && (
        <div style={{ display: "flex", gap: 11, alignItems: "center" }}>
          <Creature stock={stock} size={52} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontFamily: mono, fontSize: 11, color: "#8b93b8" }}>🎯 今日のおねがい</div>
            <div style={{ fontSize: 12.5, color: "#e8ecff", lineHeight: 1.6, marginTop: 2 }}><b>{stock.name}</b>「{done ? "ありがとう！ うれしいな♪" : wishText(wish, stock)}」</div>
          </div>
        </div>
      )}
      {stock && (done
        ? <div style={{ fontFamily: mono, fontSize: 12, color: "#ffd166", textAlign: "center", marginTop: 8 }}>💮 今日のおねがい、かなった！</div>
        : <button onClick={() => (wish.kind === "check" ? onCheck() : onOpen(stock.id))} style={{ appearance: "none", cursor: "pointer", width: "100%", marginTop: 9, padding: "8px 0", borderRadius: 9, border: `1.5px solid ${COL}88`, background: `${COL}18`, color: COL, fontSize: 12.5, fontWeight: 700, fontFamily: "inherit" }}>{wish.kind === "check" ? "点検する" : "会いにいく"}</button>)}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(10, minmax(0,1fr))", gap: 3, flex: 1 }}>
          {Array.from({ length: 10 }, (_, i) => <span key={i} data-stamp={i < on ? "on" : "off"} style={{ aspectRatio: "1", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, lineHeight: 1, border: i < on ? "none" : "1.5px dashed #333a5c" }}>{i < on ? "💮" : ""}</span>)}
        </div>
        <span style={{ fontSize: 10.5, color: "#8b93b8", whiteSpace: "nowrap" }}>{page}枚目・全部で{n}個</span>
      </div>
      <div style={{ fontSize: 10, color: "#5b6284", marginTop: 6 }}>調べる・書くためのきっかけです（株価とは関係ありません）。お休みしてもスタンプは減りません</div>
    </div>
  );
}
