/* パーティ分析・実績バッジ・バックアップの各モーダル */

import { pnlOf, fmtMoney } from "../lib/holdings.js";
import { useUsdJpy } from "../lib/fx.js";
import { useState, useRef } from "react";
import { Gauge, btnStyle, Overlay } from "./ui.jsx";
import { SyncPanel } from "./SyncPanel.jsx";
import { TYPES, ACHIEVEMENTS } from "../data/constants.js";
import { achProgress, evalAchievements, titleOf } from "../lib/stock.js";
import { TITLES } from "../data/constants.js";
import { today, ymd } from "../lib/util.js";

/* 📊 パーティ分析: 保有銘柄のタイプの割合。2026-12に銘柄の数→評価額(金額)で見るように直した。
   以前は数だけで「✓ 偏りは大きくありません」と出し、1銘柄が評価額の6割でも気づけなかった。良し悪しの判定は出さない */
function PartyModal({ stocks, quotes, onClose }) {
  const holds = stocks.filter((s) => s.status === "hold");
  const pn = holds.map((s) => ({ s, p: pnlOf(s, (quotes || {})[s.id]) }));
  const curs = [...new Set(pn.filter((x) => x.p).map((x) => x.p.currency))];
  const fx = useUsdJpy(curs.length > 1);
  const rate = (c) => (c === "USD" && curs.length > 1 ? (fx ? fx.rate : null) : 1);
  const priced = pn.filter((x) => x.p && rate(x.p.currency)).map((x) => ({ s: x.s, v: x.p.value * rate(x.p.currency) }));
  const cur = curs.length > 1 ? "JPY" : curs[0] || "JPY";
  const total = priced.reduce((a, x) => a + x.v, 0);
  const by = {};
  priced.forEach((x) => { const r = (by[x.s.type] ||= { key: x.s.type, v: 0, names: [] }); r.v += x.v; r.names.push(x); });
  const rows = Object.values(by).sort((a, b) => b.v - a.v);
  const missing = holds.filter((s) => !priced.some((x) => x.s.id === s.id)).map((s) => s.name);
  return (
    <Overlay onClose={onClose} z={60}>
      <div style={{ background: "#0e1122", border: "2px solid #3b4470", borderRadius: 18, padding: 18 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontFamily: "'DotGothic16', monospace", fontSize: 15, color: "#60a5fa" }}>📊 パーティ編成分析</div>
          <button onClick={onClose} aria-label="閉じる" style={{ all: "unset", cursor: "pointer", color: "#8b93b8", fontSize: 18, padding: 4 }}>✕</button>
        </div>
        <div style={{ fontSize: 11.5, color: "#8b93b8", marginTop: 2, marginBottom: 14 }}>
          保有{holds.length}銘柄の評価額を、タイプごとに分けた割合{total > 0 && <>（合計 {fmtMoney(total, cur)}{curs.length > 1 ? "・円換算" : ""}）</>}
        </div>
        {holds.length === 0 ? (
          <div style={{ fontSize: 12.5, color: "#5b6284", textAlign: "center", padding: "20px 0" }}>保有銘柄がまだいません</div>
        ) : rows.length === 0 ? (
          <div style={{ fontSize: 12.5, color: "#5b6284", textAlign: "center", padding: "20px 0", lineHeight: 1.8 }}>評価額を出せる銘柄がありません。<br />株数と平均取得単価を入れるか、株価の取得をお待ちください</div>
        ) : (
          <>
            {rows.map((r) => {
              const t = TYPES[r.key] || TYPES.metal;
              const pct = (r.v / total) * 100;
              return (
                <div key={r.key} data-party={r.key} style={{ marginBottom: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, fontSize: 12, marginBottom: 3 }}>
                    <span style={{ color: t.color, fontWeight: 700 }}>{t.icon} {t.label}<span style={{ color: "#5b6284", fontWeight: 400, fontSize: 10 }}>（{t.sub}）</span></span>
                    <span style={{ fontFamily: "'DotGothic16', monospace", color: "#f2f4ff", fontSize: 15 }}>{pct.toFixed(1)}%</span>
                  </div>
                  <Gauge value={pct} max={100} color={t.color} />
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 10.5, color: "#8b93b8", marginTop: 3 }}>
                    <span style={{ minWidth: 0 }}>{[...r.names].sort((a, b) => b.v - a.v).map((x) => `${x.s.name} ${((x.v / total) * 100).toFixed(1)}%`).join("・")}</span>
                    <span style={{ whiteSpace: "nowrap" }}>{fmtMoney(r.v, cur)}</span>
                  </div>
                </div>
              );
            })}
            {missing.length > 0 && <div style={{ fontSize: 10.5, color: "#8b93b8", lineHeight: 1.6 }}>株価などが無く、入っていない銘柄：{missing.join("・")}</div>}
            <div style={{ fontSize: 10, color: "#5b6284", marginTop: 8, lineHeight: 1.6 }}>
              参考株価（遅延）で計算した評価額の割合という事実です。良し悪しの判定や売買の推奨ではありません。
              {curs.length > 1 && fx && <> 1ドル＝{fx.rate.toFixed(2)}円（{ymd(fx.date)}・遅延）で換算しています。</>}
            </div>
          </>
        )}
      </div>
    </Overlay>
  );
}

function BadgeModal({ stocks, stamps = 0, onClose }) {
  const unlocked = evalAchievements(stocks);
  const prog = achProgress(stocks, stamps);
  // 進み具合: つぎの目標までの棒と「7/10件」。目標を全部こえたら、いまの数だけ
  const Prog = ({ id }) => {
    const p = prog[id];
    if (!p) return null;
    const next = p.goals.find((g) => p.now < g), medals = p.goals.length > 1 ? p.goals.filter((g) => p.now >= g).length : 0;
    return (
      <div data-prog={id} style={{ marginTop: 7 }}>
        {p.goals.length > 1 && <div style={{ fontSize: 13, letterSpacing: 2, lineHeight: 1.2 }}>{["🥉", "🥈", "🥇"].map((m, i) => <span key={m} style={{ opacity: i < medals ? 1 : 0.2, filter: i < medals ? "none" : "grayscale(1)" }}>{m}</span>)}</div>}
        {next && <div style={{ height: 5, borderRadius: 3, background: "#252b48", overflow: "hidden", marginTop: 4 }}><div style={{ width: `${Math.min(100, (p.now / next) * 100)}%`, height: "100%", background: "#ffd166" }} /></div>}
        <div style={{ fontSize: 10.5, color: "#c7cdec", marginTop: 3, fontVariantNumeric: "tabular-nums" }}>{next ? `${p.now}/${next}${p.unit}（あと${next - p.now}）` : p.goals.length > 1 ? `${p.now}${p.unit}` : "達成"}</div>
      </div>
    );
  };
  return (
    <Overlay onClose={onClose} z={60}>
      <div style={{ background: "#0e1122", border: "2px solid #3b4470", borderRadius: 18, padding: 18 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontFamily: "'DotGothic16', monospace", fontSize: 15, color: "#ffd166" }}>
            🎖 実績バッジ <span style={{ fontSize: 12, color: "#8b93b8" }}>{unlocked.size}/{ACHIEVEMENTS.length}</span>
          </div>
          <button onClick={onClose} style={{ all: "unset", cursor: "pointer", color: "#8b93b8", fontSize: 18, padding: 4 }}>✕</button>
        </div>
        {/* 称号: バッジの数で上がる。次の称号まであと何個かを出す */}
        {(() => {
          const cur = titleOf(unlocked.size), next = TITLES.find((t) => t.min > unlocked.size);
          return (
            <div style={{ marginTop: 12, border: "1.5px solid #ffd16655", borderRadius: 12, padding: "10px 12px", background: "#1c160a" }}>
              <div style={{ fontSize: 10.5, color: "#8b93b8" }}>いまの称号</div>
              <div style={{ fontFamily: "'DotGothic16', monospace", fontSize: 17, color: "#ffd166" }}>🎖 {cur.name}</div>
              <div style={{ fontSize: 10.5, color: "#8b93b8", marginTop: 2 }}>
                {next ? `つぎの称号「${next.name}」まで あとバッジ${next.min - unlocked.size}個` : "最高の称号です"}
              </div>
            </div>
          );
        })()}
        {/* スタンプはバッジの数に入れない(称号・牧場の飾りの条件を変えないため) */}
        <div style={{ marginTop: 10, border: "1.5px solid #252b48", borderRadius: 12, padding: "10px 12px", background: "#10142a", textAlign: "center" }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: "#c7cdec" }}>💮 今日のおねがい スタンプ</div><Prog id="stamps" />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10, marginTop: 14 }}>
          {ACHIEVEMENTS.map((a) => {
            const got = unlocked.has(a.id);
            return (
              <div key={a.id} style={{
                border: `1.5px solid ${got ? "#ffd16688" : "#252b48"}`, borderRadius: 12, padding: "12px 10px",
                textAlign: "center", background: got ? "#1c160a" : "#10142a",
              }}>
                <div style={{ fontSize: 26, filter: got ? "none" : "grayscale(1)", opacity: got ? 1 : 0.45 }}>{a.icon}</div>
                <div style={{ fontSize: 12, fontWeight: 800, color: got ? "#ffd166" : "#8b93b8", marginTop: 4 }}>{a.name}</div>
                <div style={{ fontSize: 10, color: "#8b93b8", marginTop: 3, lineHeight: 1.5 }}>{a.desc}</div>
                <Prog id={a.id} />
              </div>
            );
          })}
        </div>
      </div>
    </Overlay>
  );
}

function DataPortModal({ stocks, onExport, onImport, onBackupDone, specials = [], onSpecialPack, onClearSpecials, onClose }) {
  const packRef = useRef(null);
  const onPackFile = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setMsg(null);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const next = await onSpecialPack(JSON.parse(reader.result));
        setMsg(next ? { ok: true, text: `とくべつパックを読み込みました（${next.length}キャラ）。これからの新規登録で低確率で登場します` }
          : { ok: false, text: "このファイルはとくべつパックとして読み込めませんでした" });
      } catch (err) {
        setMsg({ ok: false, text: "このファイルはとくべつパックとして読み込めませんでした" });
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };
  const [preview, setPreview] = useState(null); // 読み込んだバックアップの中身 {data, stockCount, noteCount}
  const [mode, setMode] = useState("merge"); // 'merge'|'replace'
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // {ok, text}
  const fileRef = useRef(null);

  const totalNotes = (notes) => Object.values(notes || {}).reduce((a, arr) => a + (Array.isArray(arr) ? arr.length : 0), 0);

  const doExport = async () => {
    setBusy(true); setMsg(null);
    try {
      const data = await onExport();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `kabu-dex-backup-${today()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      if (onBackupDone) onBackupDone(); // 最終バックアップ日を更新(リマインダーを止める)
      setMsg({ ok: true, text: `${data.stocks.length}銘柄・${totalNotes(data.notes)}件の記録を書き出しました` });
    } catch (e) {
      setMsg({ ok: false, text: "書き出しに失敗しました。もう一度お試しください" });
    }
    setBusy(false);
  };

  const onFile = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setMsg(null); setPreview(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!data || !Array.isArray(data.stocks)) throw new Error("bad format");
        const valid = data.stocks.filter((s) => s && s.name && s.code != null);
        if (valid.length === 0) throw new Error("empty");
        setPreview({ data, stockCount: valid.length, noteCount: totalNotes(data.notes), exportedAt: data.exportedAt || "" });
      } catch (err) {
        setMsg({ ok: false, text: "このファイルはKABU DEXのバックアップとして読み込めませんでした" });
      }
    };
    reader.readAsText(file);
    e.target.value = ""; // 同じファイルの再選択を許可
  };

  const doImport = async () => {
    if (!preview) return;
    if (mode === "replace" && !window.confirm("現在の図鑑と調査記録をバックアップの内容で置き換えます。よろしいですか？\n（この操作は元に戻せません。先に「書き出し」で現状を保存しておくと安全です）")) return;
    setBusy(true); setMsg(null);
    try {
      const result = await onImport(preview.data, mode);
      setMsg({ ok: true, text: mode === "replace"
        ? `置き換えました（${result.stockCount}銘柄・${result.noteCount}件の記録）`
        : `${result.stockCount}銘柄・${result.noteCount}件の記録を追加しました${result.skipped > 0 ? `（登録済みの${result.skipped}銘柄はスキップ）` : ""}` });
      setPreview(null);
    } catch (e) {
      setMsg({ ok: false, text: "読み込みに失敗しました。既存のデータは変更されていません" });
    }
    setBusy(false);
  };

  const secTitle = { fontFamily: "'DotGothic16', monospace", fontSize: 13, color: "#dfe4ff", marginBottom: 6 };

  return (
    <Overlay onClose={onClose} z={60}>
      <div style={{ background: "#0e1122", border: "2px solid #3b4470", borderRadius: 18, padding: 18 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontFamily: "'DotGothic16', monospace", fontSize: 15, color: "#4ade80" }}>💾 バックアップ</div>
          <button onClick={onClose} style={{ all: "unset", cursor: "pointer", color: "#8b93b8", fontSize: 18, padding: 4 }}>✕</button>
        </div>
        <div style={{ fontSize: 11.5, color: "#8b93b8", marginTop: 2, marginBottom: 14, lineHeight: 1.7 }}>
          データはブラウザ内（localStorage）に保存されているため、キャッシュ削除などで消えることがあります。定期的にファイルへ書き出しておくのがおすすめです。
        </div>

        <SyncPanel />

        {/* エクスポート */}
        <div style={{ border: "1px solid #252b48", borderRadius: 12, padding: "12px 14px", marginBottom: 12 }}>
          <div style={secTitle}>📤 書き出し（エクスポート）</div>
          <div style={{ fontSize: 11.5, color: "#8b93b8", marginBottom: 10 }}>
            図鑑の全銘柄と生態調査記録をJSONファイルとしてダウンロードします（現在 {stocks.length}銘柄）
          </div>
          <button onClick={doExport} disabled={busy} style={{ ...btnStyle("#4ade80"), opacity: busy ? 0.5 : 1 }}>
            ⬇ JSONファイルに書き出す
          </button>
        </div>

        {/* インポート */}
        <div style={{ border: "1px solid #252b48", borderRadius: 12, padding: "12px 14px" }}>
          <div style={secTitle}>📥 読み込み（インポート）</div>
          <div style={{ fontSize: 11.5, color: "#8b93b8", marginBottom: 10 }}>
            書き出したバックアップファイルを選んで復元します
          </div>
          <input ref={fileRef} type="file" accept=".json,application/json" onChange={onFile} style={{ display: "none" }} />
          <button onClick={() => fileRef.current && fileRef.current.click()} disabled={busy} style={{ ...btnStyle("#60a5fa"), opacity: busy ? 0.5 : 1 }}>
            📂 ファイルを選ぶ
          </button>

          {preview && (
            <div style={{ marginTop: 12, background: "#12152a", border: "1px solid #2a3050", borderRadius: 10, padding: "10px 12px" }}>
              <div style={{ fontSize: 12, color: "#dfe4ff", marginBottom: 8 }}>
                📄 {preview.stockCount}銘柄・{preview.noteCount}件の記録
                {preview.exportedAt && <span style={{ color: "#5b6284", fontSize: 10.5 }}>（{String(preview.exportedAt).slice(0, 10)} 書き出し）</span>}
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
                {[["merge", "➕ 追加（登録済みの証券コードはスキップ）", "#60a5fa"], ["replace", "♻ 置き換え（現在のデータを消して復元）", "#f87171"]].map(([k, label, color]) => (
                  <button key={k} onClick={() => setMode(k)} style={{
                    all: "unset", cursor: "pointer", padding: "6px 11px", borderRadius: 999, fontSize: 11, fontWeight: 700,
                    border: `1.5px solid ${mode === k ? color : "#252b48"}`,
                    background: mode === k ? `${color}1a` : "transparent",
                    color: mode === k ? color : "#5b6284",
                  }}>{label}</button>
                ))}
              </div>
              <button onClick={doImport} disabled={busy} style={{
                all: "unset", cursor: "pointer", padding: "8px 16px", borderRadius: 10, fontSize: 12.5, fontWeight: 800,
                background: mode === "replace" ? "#f87171" : "#60a5fa", color: "#0a0d1c", opacity: busy ? 0.5 : 1,
              }}>
                {busy ? "読み込み中…" : mode === "replace" ? "置き換えて復元する" : "図鑑に追加する"}
              </button>
            </div>
          )}
        </div>

        {/* とくべつパック(この端末だけ・公開版には入っていない特別キャラ) */}
        {onSpecialPack && (
          <div style={{ border: "1px solid #3a3320", borderRadius: 12, padding: "12px 14px", marginTop: 12 }}>
            <div style={{ ...secTitle, color: "#ffd166" }}>🌟 とくべつパック</div>
            <div style={{ fontSize: 11.5, color: "#8b93b8", marginBottom: 10, lineHeight: 1.7 }}>
              特別キャラのドット絵をこの端末に読み込みます（アプリ本体・公開URLには入っていません）。
              読み込むと、これから<b>新しく登録する銘柄</b>が低確率で特別キャラになります。
              <br />いま：{specials.length ? `${specials.length}キャラ読み込み済み` : "未読み込み"}
            </div>
            <input ref={packRef} type="file" accept=".json,application/json" onChange={onPackFile} style={{ display: "none" }} />
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button onClick={() => packRef.current && packRef.current.click()} disabled={busy} style={{ ...btnStyle("#ffd166"), opacity: busy ? 0.5 : 1 }}>
                📂 パックを読み込む
              </button>
              {specials.length > 0 && (
                <button onClick={() => { if (window.confirm("この端末からとくべつパックを外します。特別キャラになっている銘柄は、通常の種族の姿で表示されます（パックを読み込み直せば戻ります）。よろしいですか？")) onClearSpecials(); }} style={btnStyle("#8b93b8")}>
                  外す
                </button>
              )}
            </div>
          </div>
        )}

        {msg && (
          <div style={{
            marginTop: 12, borderRadius: 10, padding: "9px 12px", fontSize: 12, lineHeight: 1.6,
            background: msg.ok ? "#0e2418" : "#2e1414",
            border: `1px solid ${msg.ok ? "#4ade8044" : "#f8717166"}`,
            color: msg.ok ? "#86efac" : "#fca5a5",
          }}>
            {msg.ok ? "✓ " : "⚠ "}{msg.text}
          </div>
        )}
      </div>
    </Overlay>
  );
}

/* ============ 牧場モード ============ */

// 動きの元気さ: 0=げんき(はねる) 1=ふつう 2=のんびり 3=すいみん(90日超)

export { PartyModal, BadgeModal, DataPortModal };
