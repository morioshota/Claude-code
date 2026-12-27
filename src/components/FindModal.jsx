/* 📚 調査記録の横断検索の画面(2026-12・オーナー要望)。探し方は lib/find.js
   結果をタップすると銘柄の詳細を開き、当たった所まで移動する(閉じると、この結果に戻る)。
   ⚠ 探した言葉・位置は memo(KabuDex が持つ ref)に残す——詳細を開くあいだ、この画面は外れるため */
import { useState, useEffect, useMemo, useRef, useDeferredValue } from "react";
import { Creature, Overlay, FilterChip } from "./ui.jsx";
import { FIND_KINDS, buildEntries, findEntries, snippetsOf, markParts } from "../lib/find.js";
import { ymd } from "../lib/util.js";

const mono = "'DotGothic16', ui-monospace, monospace";
const PER_STOCK = 3; // 銘柄ごとに、はじめに見せる件数

const Marked = ({ parts }) => parts.map((p, i) => (p.hit
  ? <mark key={i} style={{ background: "#ffd16640", color: "#ffe9a8", borderRadius: 3, padding: "0 1px" }}>{p.t}</mark>
  : <span key={i}>{p.t}</span>));

export function FindModal({ stocks, loadAll, memo, onOpen, onClose }) {
  const [q, setQ] = useState(memo.current.q || "");
  const [kind, setKind] = useState(memo.current.kind || "all");
  const [openAll, setOpenAll] = useState(memo.current.openAll || {});
  const [notes, setNotes] = useState(memo.current.notes || null);
  const box = useRef(null);
  const dq = useDeferredValue(q); // 打つ手を止めない(結果は少し遅れてよい)

  useEffect(() => { let alive = true; loadAll().then((n) => { if (alive) { setNotes(n); memo.current.notes = n; } }); return () => { alive = false; }; }, [stocks]); // eslint-disable-line react-hooks/exhaustive-deps
  const scroller = () => box.current && box.current.closest("[data-overlay]");
  useEffect(() => { const el = scroller(); if (el && memo.current.top) el.scrollTop = memo.current.top; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const entries = useMemo(() => (notes ? buildEntries(stocks, notes) : []), [stocks, notes]);
  const { terms, groups, counts } = useMemo(() => findEntries(entries, dq, kind), [entries, dq, kind]);
  const nameOf = Object.fromEntries(stocks.map((s) => [s.id, s]));
  const noteN = notes ? Object.values(notes).reduce((a, n) => a + n.length, 0) : 0;

  const open = (e) => {
    const el = scroller();
    memo.current = { q, kind, openAll, notes, top: el ? el.scrollTop : 0 };
    onOpen(e.stockId, { kind: e.kind, noteId: e.noteId, terms });
  };

  return (
    <Overlay onClose={onClose} z={50}>
      <div ref={box} style={{ background: "#0e1122", border: "2px solid #3b4470", borderRadius: 18, padding: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <span style={{ fontFamily: mono, fontSize: 15, color: "#4ade80" }}>📚 調査記録をさがす</span>
          <button onClick={onClose} aria-label="閉じる" style={{ all: "unset", cursor: "pointer", color: "#8b93b8", fontSize: 18, width: 40, height: 40, textAlign: "center", margin: "-8px -8px -8px 0" }}>✕</button>
        </div>
        <input value={q} onChange={(e) => { setQ(e.target.value); setOpenAll({}); }} autoFocus={!memo.current.q} enterKeyHint="search"
          onKeyDown={(e) => { if (e.key === "Enter") e.target.blur(); }} aria-label="さがす言葉" placeholder="例: 円安 / 受注残 / 上方修正"
          style={{ width: "100%", boxSizing: "border-box", background: "#0b0e1d", border: "1px solid #2a3050", borderRadius: 10, color: "#eef1ff", padding: "10px 12px", fontSize: 16, outline: "none" }} />
        <div style={{ fontSize: 10.5, color: "#6b7394", margin: "6px 2px 10px", lineHeight: 1.6 }}>
          空白で区切ると、全部の言葉を含むものだけになります。全角・半角やひらがな・カタカナの違いは気にしなくて大丈夫です
        </div>

        {terms.length > 0 && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
            <FilterChip active={kind === "all"} onClick={() => setKind("all")} color="#8b93b8">すべて {counts.all}</FilterChip>
            {FIND_KINDS.map((k) => (
              <FilterChip key={k.key} active={kind === k.key} onClick={() => setKind(kind === k.key ? "all" : k.key)} color="#4ade80">{k.icon} {k.label} {counts[k.key] || 0}</FilterChip>
            ))}
          </div>
        )}

        {!notes ? <div style={{ fontSize: 12.5, color: "#8b93b8", padding: "20px 0", textAlign: "center" }}>記録を読み込み中…</div>
          : terms.length === 0 ? (
            <div style={{ fontSize: 12.5, color: "#8b93b8", padding: "18px 4px", lineHeight: 1.8 }}>
              調査記録{noteN}件と、クイックメモ・仮説・わざ・じゃくてん・にげるタイミング・卒業の学びから探します。
            </div>
          ) : groups.length === 0 ? (
            <div style={{ fontSize: 12.5, color: "#8b93b8", padding: "20px 0", textAlign: "center" }}>「{dq.trim()}」を含む記録はありません</div>
          ) : (
            <>
              <div style={{ fontSize: 11, color: "#6b7394", marginBottom: 6 }}>{groups.length}銘柄・{groups.reduce((a, g) => a + g.entries.length, 0)}件（新しい順）</div>
              {groups.map((g) => {
                const s = nameOf[g.stockId];
                const list = openAll[g.stockId] ? g.entries : g.entries.slice(0, PER_STOCK);
                return (
                  <div key={g.stockId} data-find-stock={s.code} style={{ background: "#141830", border: "1px solid #262d4d", borderRadius: 12, padding: "10px 12px", marginBottom: 10 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
                      <Creature stock={s} size={30} />
                      <span style={{ fontSize: 14, fontWeight: 800, color: "#f2f4ff" }}>{s.name}</span>
                      <span style={{ fontFamily: mono, fontSize: 11, color: "#8b93b8" }}>{s.code}</span>
                    </div>
                    {list.map((e) => {
                      const sn = snippetsOf(e.text, terms);
                      return (
                        <button key={e.key} onClick={() => open(e)} data-find-entry={e.kind}
                          style={{ all: "unset", cursor: "pointer", display: "block", width: "100%", boxSizing: "border-box", padding: "8px 0", borderTop: "1px dashed #262d4d" }}>
                          <div style={{ fontSize: 11, color: "#8b93b8", overflowWrap: "anywhere" }}>
                            {e.date && <span style={{ fontFamily: mono, marginRight: 6 }}>{ymd(e.date)}</span>}
                            {(FIND_KINDS.find((k) => k.key === e.kind) || {}).icon} {e.label}
                            {e.ai && <span style={{ color: "#c084fc" }}>（🤖下書き・要検証）</span>}
                            {e.title && <span style={{ color: "#dfe4ff", fontWeight: 700 }}>　<Marked parts={markParts(e.title, terms)} /></span>}
                          </div>
                          {sn.list.map((x, i) => (
                            <div key={i} style={{ fontSize: 12.5, color: "#c7cdec", lineHeight: 1.65, marginTop: 3, overflowWrap: "anywhere" }}>
                              {x.head && "…"}<Marked parts={x.parts} />{x.tail && "…"}
                            </div>
                          ))}
                          {sn.more > 0 && <div style={{ fontSize: 10.5, color: "#6b7394", marginTop: 2 }}>この記録の中に、ほか{sn.more}か所</div>}
                        </button>
                      );
                    })}
                    {g.entries.length > list.length && (
                      <button onClick={() => setOpenAll({ ...openAll, [g.stockId]: true })} style={{ all: "unset", cursor: "pointer", display: "block", width: "100%", textAlign: "center", fontSize: 11.5, color: "#ffd166", padding: "7px 0 2px" }}>▼ ほか{g.entries.length - list.length}件</button>
                    )}
                  </div>
                );
              })}
            </>
          )}
      </div>
    </Overlay>
  );
}
