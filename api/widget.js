/*
 * 📱 iPhoneのホーム画面ウィジェット用のデータ (Vercel Serverless Function)  2026-12
 * Scriptable に貼ったコード(src/lib/widgetScript.js)が「見るだけの鍵」をつけて呼ぶ。
 *   GET /api/widget   Authorization: Bearer kdw_…
 * - 鍵で分かるのは、ここで返すまとめ(合計・お知らせ・絵)だけ。図鑑の中身や調査記録は返さず、書き換えもできない
 * - 鍵は ☁️同期 の画面で作る/止める(api/sync.js の widget-key)
 * - 元データは同期でクラウドに置いた図鑑。株価は遅延の参考値。事実だけを返す
 */
import { R, widgetKeyOk } from "./sync.js";
import { quoteOf } from "./quote.js";
import { symbolFor } from "../src/lib/quotes.js";
import { widgetTargets, widgetData, widgetLayout, mascotOf } from "../src/lib/widgetData.js";
import { widgetArt } from "../src/lib/widgetArt.js";
import { fundPrices } from "./fund.js";
import { fundSummary, normFunds, hasFunds } from "../src/lib/funds.js";
import { phaseOfHour } from "../src/lib/scenery.js";

const send = (res, status, body) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
};
const closeOf = async (symbol) => { const q = await quoteOf(symbol); return q.status === 200 ? q.body : null; };

export default async function handler(req, res) {
  if (req.method !== "GET") return send(res, 405, { error: "GETのみ" });
  try {
    const r = R();
    if (!r) return send(res, 503, { error: "同期の準備がまだです" });
    if (!(await widgetKeyOk(req, r))) return send(res, 401, { error: "鍵が使えません。アプリで作り直してください" });
    const doc = JSON.parse((await r.get("kd:doc")) || "null");
    if (!doc || !Array.isArray(doc.stocks)) return send(res, 404, { error: "クラウドに図鑑がまだありません" });

    const jst = new Date(Date.now() + 9 * 3600e3); // サーバーの時計はUTCなので日本時間にそろえる
    const date = jst.toISOString().slice(0, 10), hour = jst.getUTCHours() + jst.getUTCMinutes() / 60;
    const targets = widgetTargets(doc.stocks), symbols = targets.map(symbolFor);
    const list = [...new Set(symbols.filter(Boolean))];
    // 🌳積立の基準価額も同時に取る(取れなければ、自分の取引の値段での目安)
    const F = hasFunds(doc.funds) ? normFunds(doc.funds) : null, px = {};
    const ids = F ? [...new Set([...F.tx.map((t) => t.fund), ...F.plans.map((p) => p.fund)])].filter((f) => /^[mr]\d+$/.test(f)) : [];
    const [[fx, ...got]] = await Promise.all([Promise.all(["JPY=X", ...list].map(closeOf)), ...ids.map((id) => fundPrices(id).then((p) => { if (p) px[id] = p; }).catch(() => {}))]);
    const bySymbol = Object.fromEntries(list.map((s, i) => [s, got[i]]));
    const quotes = {};
    targets.forEach((s, i) => { if (bySymbol[symbols[i]]) quotes[s.id] = bySymbol[symbols[i]]; });
    const rate = fx && fx.close > 50 && fx.close < 500 ? fx.close : null;

    return send(res, 200, { ...widgetLayout(widgetData(doc.stocks, quotes, rate, date, F ? fundSummary(F, px, date) : null)), bg: widgetArt(mascotOf(doc.stocks, date), phaseOfHour(hour)).toString("base64") });
  } catch (e) {
    return send(res, 500, { error: "ウィジェットのデータを作れませんでした" });
  }
}
