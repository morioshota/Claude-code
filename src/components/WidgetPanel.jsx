/* 📱 ホーム画面ウィジェットの設定(☁️同期の中)。見るだけの鍵を作り、Scriptableに貼るコードを渡す */
import { useState, useEffect } from "react";
import { btnStyle } from "./ui.jsx";
import { widgetKey } from "../lib/sync.js";
import { widgetScript } from "../lib/widgetScript.js";

export function WidgetPanel() {
  const [at, setAt] = useState(undefined); // 今ある鍵を作った日時(null=なし)
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { widgetKey("status").then((r) => setAt(r.createdAt)).catch(() => setAt(null)); }, []);
  const run = async (fn) => { setBusy(true); setMsg(""); try { await fn(); } catch (e) { setMsg(`⚠ ${e.message || "うまくいきませんでした"}`); } setBusy(false); };

  const issue = () => run(async () => {
    if (at && !window.confirm("新しい鍵を作ると、前の鍵は使えなくなります（ウィジェットのコードを貼り直す必要があります）。よろしいですか？")) return;
    const r = await widgetKey("issue");
    setAt(r.createdAt); setCode(widgetScript(window.location.origin, r.key));
  });
  const revoke = () => run(async () => {
    if (!window.confirm("鍵を止めます。ウィジェットは新しい数字を読めなくなります。よろしいですか？")) return;
    await widgetKey("revoke"); setAt(null); setCode(""); setMsg("鍵を止めました");
  });
  const copy = () => run(async () => {
    try { await navigator.clipboard.writeText(code); setMsg("✓ コピーしました。Scriptable を開いて貼り付けてください"); }
    catch (e) { throw new Error("コピーできませんでした。下の枠を長押しして「すべてを選択」→「コピー」してください"); }
  });

  const small = { fontSize: 12, color: "#8b93b8", lineHeight: 1.7 };
  return (
    <div data-widget-panel style={{ marginTop: 12, paddingTop: 10, borderTop: "1px dashed #1f3a5a" }}>
      <div style={{ fontSize: 13, color: "#7dd3fc", fontWeight: 700, marginBottom: 4 }}>📱 ホーム画面ウィジェット</div>
      <div style={{ ...small, marginBottom: 8 }}>
        無料アプリ「Scriptable」で、保有資産とモンスターをホーム画面に出します。鍵は<b>見るだけ</b>で、分かるのは合計とお知らせ、日替わりの1匹だけです。
        {at ? <><br /><span style={{ color: "#86efac" }}>✓ 鍵があります（{new Date(at).toLocaleDateString("ja-JP")} に作成）</span></> : null}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {code && <button disabled={busy} onClick={copy} style={btnStyle("#4ade80")}>📋 コードをコピー</button>}
        {!code && <button disabled={busy || at === undefined} onClick={issue} style={btnStyle("#7dd3fc")}>{at ? "🔑 鍵を作り直す" : "🔑 鍵を作る"}</button>}
        {at && <button disabled={busy} onClick={revoke} style={btnStyle("#8b93b8")}>鍵を止める</button>}
      </div>
      {code && (
        <>
          <textarea readOnly value={code} aria-label="ウィジェットのコード" style={{ boxSizing: "border-box", width: "100%", height: 70, marginTop: 8, background: "#12152a", border: "1px solid #2a3050", borderRadius: 8, color: "#8b93b8", fontSize: 10.5, padding: 8 }} />
          <ol style={{ ...small, paddingLeft: 18, margin: "8px 0 0" }}>
            <li>App Store で「Scriptable」を入れる</li>
            <li>「コードをコピー」→ Scriptable の右上「＋」→ 貼り付けて「Done」</li>
            <li>ホーム画面を長押し →「編集」→「ウィジェットを追加」→ Scriptable の<b>中サイズ（横長）</b></li>
            <li>置いたウィジェットを長押し →「ウィジェットを編集」→ Script で貼り付けたものを選ぶ</li>
          </ol>
          <div style={{ ...small, marginTop: 6 }}><b>もうウィジェットを置いてある場合</b>：Scriptable で前のコードを開き、中身を全部消してから貼り付けて「Done」。置き直しはいりません。</div>
          <div style={{ ...small, color: "#fcd34d", marginTop: 6 }}>コードには鍵が入っています。人に渡さないでください。この画面を閉じると、同じコードはもう出せません（作り直しはできます）。</div>
        </>
      )}
      {msg && <div style={{ ...small, marginTop: 8, color: msg[0] === "⚠" ? "#fca5a5" : "#86efac" }}>{msg}</div>}
    </div>
  );
}
