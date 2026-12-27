/* 銘柄の追加・編集フォーム */

import { useState } from "react";
import { btnStyle, Overlay } from "./ui.jsx";
import { TYPES, STATUSES } from "../data/constants.js";
import { DEFAULT_STOP_LOSS_PCT, stopLossPctOf, stopLossPriceOf } from "../lib/holdings.js";
import { exitPriceOf } from "../lib/plan.js";
import { SaleFields, TradeSummary } from "./Album.jsx";
import { replayTrades } from "../lib/lots.js";
import { uid } from "../lib/util.js";

function StockForm({ initial, onSave, onCancel }) {
  const [f, setF] = useState(initial || {
    name: "", code: "", market: "", type: "tech", status: "watch",
    hypothesis: "", bullets: [], risks: [], triggers: [], logs: [],
  });
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const listToText = (a) => (a || []).join("\n");
  const textToList = (s) => s.split("\n").map((x) => x.trim()).filter(Boolean);

  const label = { fontFamily: "'DotGothic16', monospace", fontSize: 11, color: "#8b93b8", letterSpacing: 1.5, display: "block", marginBottom: 4, marginTop: 12 };
  const input = { width: "100%", boxSizing: "border-box", background: "#0b0e1d", border: "1px solid #2a3050", borderRadius: 8, color: "#eef1ff", padding: "9px 10px", fontSize: 13.5, outline: "none" };

  return (
    <Overlay onClose={onCancel} z={60}>
      <div style={{ background: "#0e1122", border: "2px solid #3b4470", borderRadius: 18, padding: 18 }}>
        <div style={{ fontFamily: "'DotGothic16', monospace", fontSize: 15, color: "#ffd166", marginBottom: 4 }}>
          {initial ? "▶ カードを編集" : "▶ あたらしい銘柄をゲット！"}
        </div>
        <div style={{ fontSize: 11.5, color: "#8b93b8" }}>リサーチした銘柄を図鑑に登録します</div>

        <label style={label}>銘柄名 *</label>
        <input style={input} value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="例: 明電舎" />

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>
            <label style={label}>コード *</label>
            <input style={input} value={f.code} onChange={(e) => set("code", e.target.value)} placeholder="例: 6508" />
          </div>
          <div>
            <label style={label}>市場</label>
            <input style={input} value={f.market} onChange={(e) => set("market", e.target.value)} placeholder="例: 東証プライム" />
          </div>
        </div>

        <label style={label}>タイプ（セクター属性）</label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {Object.entries(TYPES).map(([k, t]) => (
            <button key={k} onClick={() => set("type", k)} style={{
              all: "unset", cursor: "pointer", padding: "5px 10px", borderRadius: 999,
              border: `1.5px solid ${f.type === k ? t.color : "#2a3050"}`,
              background: f.type === k ? t.dark : "transparent",
              color: f.type === k ? t.color : "#8b93b8", fontSize: 11.5, fontWeight: 700,
            }}>
              {t.icon} {t.label}<span style={{ fontSize: 9, opacity: .7 }}>（{t.sub}）</span>
            </button>
          ))}
        </div>
        {f.type === "basket" && (
          <div style={{ fontSize: 10.5, color: "#8b93b8", marginTop: 6, lineHeight: 1.6 }}>
            🧺 東証のETF（例: 1321）や米国のETF（例: VOO）は、証券コード・ティッカーを入れると参考株価が取れます。投資信託はコードが無いので株価は自動で取れません。PERなどの指標はETFでは「—」になることが多いです。
          </div>
        )}

        <label style={label}>ステータス</label>
        <div style={{ display: "flex", gap: 6 }}>
          {Object.entries(STATUSES).map(([k, s]) => (
            <button key={k} onClick={() => set("status", k)} style={{
              all: "unset", cursor: "pointer", padding: "6px 12px", borderRadius: 8,
              border: `1.5px solid ${f.status === k ? s.color : "#2a3050"}`,
              color: f.status === k ? s.color : "#5b6284", fontSize: 12, fontWeight: 700,
            }}>{s.icon} {s.label}</button>
          ))}
        </div>

        {/* 保有情報(任意): 評価額・含み損益の事実表示に使う。推奨表示には使わない(CLAUDE.md) */}
        {f.status === "hold" && (
          <div style={{ background: "#10142a", border: "1px solid #262d4d", borderRadius: 10, padding: "4px 12px 12px", marginTop: 12 }}>
            <label style={label}>保有情報（任意・評価額と含み損益の表示に使います）</label>
            {Array.isArray(f.trades) && f.trades.length > 0 ? (
              /* 売買の記録がある銘柄: ここで直せるのは「はじめの保有」(記録の1件目)。
                 いまの株数・平均取得単価・購入日は記録全体から自動で決まる(lib/lots.js。保存時に applyTrades) */
              (() => {
                const init = f.trades.find((t) => t.initial);
                const setInit = (k, v) => setF((p) => {
                  const cur = p.trades.find((t) => t.initial);
                  const nextInit = { ...(cur || { id: uid(), kind: "buy", initial: true, date: "", shares: null, price: null }), [k]: v };
                  return { ...p, trades: cur ? p.trades.map((t) => (t.initial ? nextInit : t)) : [nextInit, ...p.trades] };
                });
                const now = replayTrades(f.trades);
                return (
                  <div>
                    <label style={{ ...label, marginTop: 0 }}>🌱 はじめの保有（売買の記録の1件目）</label>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                      <div>
                        <label style={{ ...label, marginTop: 0 }}>株数</label>
                        <input style={input} type="number" inputMode="decimal" min="0" step="any" value={init ? (init.shares ?? "") : ""} placeholder="例: 100"
                          onChange={(e) => { const v = parseFloat(e.target.value); setInit("shares", Number.isFinite(v) ? v : null); }} />
                      </div>
                      <div>
                        <label style={{ ...label, marginTop: 0 }}>取得単価</label>
                        <input style={input} type="number" inputMode="decimal" min="0" step="any" value={init ? (init.price ?? "") : ""} placeholder="例: 3952"
                          onChange={(e) => { const v = parseFloat(e.target.value); setInit("price", Number.isFinite(v) ? v : null); }} />
                      </div>
                    </div>
                    <label style={{ ...label, marginTop: 10 }}>購入日</label>
                    <input style={input} type="date" value={init ? init.date || "" : ""} onChange={(e) => setInit("date", e.target.value || "")} />
                    <div style={{ fontSize: 11.5, color: "#c7cdec", marginTop: 8, lineHeight: 1.7 }}>
                      記録全体で → <b>{now.shares.toLocaleString()}株</b>・平均取得単価 <b>{now.shares > 0 ? (Math.round(now.avg * 100) / 100).toLocaleString() : "—"}</b>
                      <div style={{ fontSize: 10.5, color: "#8b93b8" }}>📒 買い増し・一部売却は銘柄詳細の「売買の記録」で追加・修正・削除できます</div>
                    </div>
                  </div>
                );
              })()
            ) : (<>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <label style={{ ...label, marginTop: 0 }}>株数</label>
                <input style={input} type="number" inputMode="decimal" min="0" step="any"
                  value={f.shares ?? ""} placeholder="例: 100"
                  onChange={(e) => { const v = parseFloat(e.target.value); set("shares", Number.isFinite(v) ? v : null); }} />
              </div>
              <div>
                <label style={{ ...label, marginTop: 0 }}>平均取得単価</label>
                <input style={input} type="number" inputMode="decimal" min="0" step="any"
                  value={f.avgPrice ?? ""} placeholder="例: 3952（米国株はドル）"
                  onChange={(e) => { const v = parseFloat(e.target.value); set("avgPrice", Number.isFinite(v) ? v : null); }} />
              </div>
            </div>
            <label style={{ ...label, marginTop: 10 }}>購入日（任意・売却後の振り返りで保有期間に使います）</label>
            <input style={input} type="date" value={f.buyDate || ""} onChange={(e) => set("buyDate", e.target.value || "")} />
            </>)}
            <div style={{ fontSize: 10, color: "#5b6284", marginTop: 6, lineHeight: 1.6 }}>
              日本株は円・米国株はドルで入力。評価額と含み損益は事実として表示されるだけで、売買判断の指標ではありません
            </div>

            {/* 損切りライン: オーナー自身が決めるルール。到達価格は平均取得単価から計算して見せる。
                ⚠ iOSのテンキーにはマイナスキーが無いので、入力は「何%下がったら」の正の数で受ける。
                   内部の保存値は従来どおり負の数(-8)のまま */}
            <label style={{ ...label, marginTop: 14 }} htmlFor="kz-stoploss">にげるライン（損切りライン・任意）</label>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span style={{ fontSize: 12, color: "#8b93b8", whiteSpace: "nowrap" }}>平均取得単価から</span>
              <input
                id="kz-stoploss" aria-label="にげるライン"
                style={{ ...input, width: 84, flex: "none", textAlign: "right" }}
                type="number" inputMode="decimal" min="0" step="any"
                value={f.stopLossPct == null ? "" : String(Math.abs(f.stopLossPct))}
                placeholder={String(Math.abs(DEFAULT_STOP_LOSS_PCT))}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  if (raw === "") { set("stopLossPct", null); return; }
                  const v = parseFloat(raw);
                  if (!Number.isFinite(v)) { set("stopLossPct", null); return; }
                  set("stopLossPct", v === 0 ? 0 : -Math.abs(v)); // マイナスは自動で付ける
                }}
              />
              <span style={{ fontSize: 12, color: "#8b93b8", whiteSpace: "nowrap" }}>％ 下がったら</span>
            </div>
            {/* よく使う値のボタン(スマホでは打つより速い) */}
            <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 7 }}>
              {[5, 8, 10, 15, 20].map((p) => {
                const on = f.stopLossPct === -p;
                return (
                  <button key={p} onClick={() => set("stopLossPct", -p)} style={{
                    all: "unset", cursor: "pointer", padding: "4px 10px", borderRadius: 999, fontSize: 11.5, fontWeight: 700,
                    border: `1.5px solid ${on ? "#f87171" : "#2a3050"}`,
                    background: on ? "#f8717122" : "transparent", color: on ? "#fca5a5" : "#6b7394",
                  }}>-{p}%</button>
                );
              })}
              <button onClick={() => set("stopLossPct", 0)} style={{
                all: "unset", cursor: "pointer", padding: "4px 10px", borderRadius: 999, fontSize: 11.5, fontWeight: 700,
                border: `1.5px solid ${f.stopLossPct === 0 ? "#8b93b8" : "#2a3050"}`,
                background: f.stopLossPct === 0 ? "#8b93b822" : "transparent", color: f.stopLossPct === 0 ? "#c7cdec" : "#6b7394",
              }}>判定しない</button>
              <button onClick={() => set("stopLossPct", null)} style={{
                all: "unset", cursor: "pointer", padding: "4px 10px", borderRadius: 999, fontSize: 11.5,
                border: "1.5px solid #2a3050", color: "#6b7394",
              }}>初期値に戻す</button>
            </div>
            {(() => {
              const pct = stopLossPctOf(f);
              const jp = /^[0-9]/.test(String(f.code || ""));
              const exit = exitPriceOf(f);
              if (exit !== null) {
                return (
                  <div style={{ fontSize: 11.5, color: "#7dd3fc", marginTop: 6, lineHeight: 1.7 }}>
                    🧭 つぎの一手に記録した撤退ライン <b>{jp ? `${Math.round(exit).toLocaleString("ja-JP")}円` : `$${exit.toFixed(2)}`}</b> を優先して使っています（ここの%は使いません）。変更は銘柄詳細の🧭つぎの一手から
                  </div>
                );
              }
              const price = stopLossPriceOf(f);
              if (pct === null) {
                return <div style={{ fontSize: 11, color: "#8b93b8", marginTop: 6 }}>この銘柄は にげるラインの判定をしません</div>;
              }
              if (price === null) {
                return <div style={{ fontSize: 11, color: "#5b6284", marginTop: 6 }}>株数と平均取得単価を入れると、到達する株価が表示されます</div>;
              }
              return (
                <div style={{ fontSize: 11.5, color: "#fca5a5", marginTop: 6, lineHeight: 1.7 }}>
                  🚨 {pct}% ＝ <b>{jp ? `${Math.round(price).toLocaleString("ja-JP")}円` : `$${price.toFixed(2)}`}</b> を下回ったらライン超過として警告します
                  {f.stopLossPct == null && <span style={{ color: "#5b6284" }}>（空欄なので共通の初期値 {DEFAULT_STOP_LOSS_PCT}% を使用）</span>}
                </div>
              );
            })()}
            <div style={{ fontSize: 10, color: "#5b6284", marginTop: 4, lineHeight: 1.6 }}>
              空欄＝共通の初期値（{DEFAULT_STOP_LOSS_PCT}%）。マイナスは自動で付くので数字だけ入れてください。
              あなた自身が決めるルールで、アプリが売買を勧めるものではありません
            </div>
          </div>
        )}

        {/* リリース済み: 売買の記録(確定した損益の事実表示に使う)。新規にリリースする場合は卒業式で入力する */}
        {f.status === "sold" && initial && initial.status === "sold" && (
          <div style={{ background: "#10142a", border: "1px solid #262d4d", borderRadius: 10, padding: "4px 12px 12px", marginTop: 12 }}>
            <label style={label}>売却の記録（任意）</label>
            <SaleFields f={f} set={set} jp={/^[0-9]/.test(String(f.code || ""))} />
            <div style={{ marginTop: 10 }}><TradeSummary stock={f} compact /></div>
          </div>
        )}

        <label style={label}>マクロ仮説（この銘柄を調べる背景）</label>
        <textarea style={{ ...input, minHeight: 54, resize: "vertical" }} value={f.hypothesis}
          onChange={(e) => set("hypothesis", e.target.value)} placeholder="例: 宇宙産業は政府支出拡大で中長期成長" />

        <label style={label}>わざ ＝ 強気材料（1行に1つ）</label>
        <textarea style={{ ...input, minHeight: 60, resize: "vertical" }} defaultValue={listToText(f.bullets)}
          onChange={(e) => set("bullets", textToList(e.target.value))} placeholder={"防衛予算の拡大\nデータセンター需要"} />

        <label style={label}>じゃくてん ＝ リスク（1行に1つ）</label>
        <textarea style={{ ...input, minHeight: 60, resize: "vertical" }} defaultValue={listToText(f.risks)}
          onChange={(e) => set("risks", textToList(e.target.value))} placeholder={"市況依存\n為替リスク"} />

        <label style={label}>にげるタイミング ＝ 前提が崩れる条件（1行に1つ）</label>
        <textarea style={{ ...input, minHeight: 50, resize: "vertical" }} defaultValue={listToText(f.triggers)}
          onChange={(e) => set("triggers", textToList(e.target.value))} placeholder="例: 2四半期連続で受注が前年割れ" />

        <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
          <button
            onClick={() => { if (f.name.trim() && f.code.trim()) onSave(f); }}
            style={{
              all: "unset", cursor: "pointer", flex: 1, textAlign: "center",
              background: f.name.trim() && f.code.trim() ? "#ffd166" : "#3a3f5c",
              color: f.name.trim() && f.code.trim() ? "#221a00" : "#6b7394",
              fontWeight: 800, borderRadius: 10, padding: "11px 0", fontSize: 14,
            }}>
            {initial ? "保存する" : "ゲットする！"}
          </button>
          <button onClick={onCancel} style={{ ...btnStyle("#8b93b8"), padding: "11px 18px" }}>やめる</button>
        </div>
      </div>
    </Overlay>
  );
}

export { StockForm };
