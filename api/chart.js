/*
 * 株価チャート用の時系列プロキシ (Vercel Serverless Function)
 * Yahoo Finance の chart API から期間ぶんの終値を取り、間引いてJSONで返す。
 *
 * 注: 現在値を返す api/quote.js と同じ非公式エンドポイントだが、crumb不要で動く系統。
 * 方針(CLAUDE.md): 返すのは日付と終値という事実のみ。騰落の判定・色分けはしない。
 */

const YF_BASE = process.env.YAHOO_BASE_URL || "https://query1.finance.yahoo.com";
const SYMBOL_RE = /^\^?[A-Za-z0-9][A-Za-z0-9.\-^]{0,11}$/;

// 期間 → Yahooのrange/interval。長期ほど粗い足にして転送量を抑える
const RANGES = {
  "1mo": { range: "1mo", interval: "1d" },
  "3mo": { range: "3mo", interval: "1d" },
  "6mo": { range: "6mo", interval: "1d" },
  "1y":  { range: "1y",  interval: "1d" },
  "3y":  { range: "3y",  interval: "1wk" },
  "5y":  { range: "5y",  interval: "1wk" },
  "10y": { range: "10y", interval: "1wk" }, // 資産の推移の「全期間」用(持ち始めが5年より前のとき)
  "max": { range: "max", interval: "1mo" },
};
const MAX_POINTS = 160; // これ以上は等間隔で間引く(折れ線の見た目は変わらない)

const send = (res, status, body) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
};

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  if (req.method === "OPTIONS") { res.statusCode = 204; res.end(); return; }
  if (req.method !== "GET") return send(res, 405, { error: "GETのみ" });

  const url = new URL(req.url, "http://localhost");
  const symbol = String(url.searchParams.get("symbol") || "").trim();
  const rangeKey = String(url.searchParams.get("range") || "1y").trim();
  if (!SYMBOL_RE.test(symbol)) return send(res, 400, { error: "symbolが不正です（例: 7203.T / RKLB）" });
  // 決算日をはさんだ値動き: ?around=YYYY-MM-DD,YYYY-MM-DD,... (日足・間引きなし)
  const around = String(url.searchParams.get("around") || "").trim();
  if (around) return aroundHandler(res, symbol, around);
  const cfg = RANGES[rangeKey];
  if (!cfg) return send(res, 400, { error: "rangeが不正です（1mo/3mo/6mo/1y/3y/5y/10y/max）" });

  try {
    const upstream = await fetch(
      `${YF_BASE}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${cfg.interval}&range=${cfg.range}`,
      { headers: { "User-Agent": "Mozilla/5.0 (compatible; kabu-dex/1.0; personal use)", Accept: "application/json" } }
    );
    if (upstream.status === 404) return send(res, 404, { error: "この銘柄の株価データが見つかりません", symbol });
    if (!upstream.ok) return send(res, 502, { error: `取得失敗 (${upstream.status})` });

    const data = await upstream.json();
    const result = data && data.chart && Array.isArray(data.chart.result) ? data.chart.result[0] : null;
    const meta = result && result.meta ? result.meta : null;
    const ts = result && Array.isArray(result.timestamp) ? result.timestamp : [];
    const quote = result && result.indicators && Array.isArray(result.indicators.quote) ? result.indicators.quote[0] : null;
    const closes = quote && Array.isArray(quote.close) ? quote.close : [];
    if (!meta || ts.length === 0 || closes.length === 0) {
      return send(res, 404, { error: "この銘柄の株価データが見つかりません", symbol });
    }

    // 欠損(休場でnullになる)を落としてから等間隔に間引く
    const pairs = [];
    for (let i = 0; i < ts.length; i++) {
      const c = closes[i];
      if (typeof c === "number" && Number.isFinite(c)) {
        pairs.push([new Date((ts[i] + (meta.gmtoffset || 0)) * 1000).toISOString().slice(0, 10), Math.round(c * 100) / 100]);
      }
    }
    if (pairs.length === 0) return send(res, 404, { error: "この銘柄の株価データが見つかりません", symbol });

    let points = pairs;
    if (pairs.length > MAX_POINTS) {
      const step = pairs.length / MAX_POINTS;
      points = [];
      for (let k = 0; k < MAX_POINTS; k++) points.push(pairs[Math.floor(k * step)]);
      if (points[points.length - 1][0] !== pairs[pairs.length - 1][0]) points.push(pairs[pairs.length - 1]); // 最新は必ず残す
    }

    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=21600");
    return send(res, 200, {
      symbol: meta.symbol || symbol,
      currency: meta.currency || (symbol.endsWith(".T") ? "JPY" : "USD"),
      range: rangeKey,
      points,
      source: "Yahoo Finance（遅延）",
    });
  } catch (e) {
    return send(res, 502, { error: "株価サーバーへの接続に失敗しました" });
  }
}

/* ---- 決算日をはさんだ値動き(2026-10・オーナー承認) ----
   各日付について「その日より前の最後の終値」と「その日より後の最初の終値」を返す。
   東証は引け後の発表が多く、米国は寄り前/引け後のどちらもあるので、前後の取引日の終値で
   どちらの発表時刻でも決算をまたぐ。返すのは終値という事実だけ(良し悪しの判定はしない) */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const movesAround = (pairs, dates) => dates.map((d) => {
  let before = null, after = null;
  for (const p of pairs) {
    if (p[0] < d) before = p;
    else if (p[0] > d) { after = p; break; }
  }
  return { date: d, before, after };
});

async function aroundHandler(res, symbol, around) {
  const dates = [...new Set(around.split(",").map((x) => x.trim()).filter((x) => DATE_RE.test(x)))].sort().slice(-80);
  if (!dates.length) return send(res, 400, { error: "aroundの日付が不正です（YYYY-MM-DD）" });
  try {
    const p1 = Math.floor(Date.parse(dates[0]) / 1000) - 20 * 86400;
    const p2 = Math.floor(Date.now() / 1000) + 86400;
    const upstream = await fetch(
      `${YF_BASE}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&period1=${p1}&period2=${p2}`,
      { headers: { "User-Agent": "Mozilla/5.0 (compatible; kabu-dex/1.0; personal use)", Accept: "application/json" } }
    );
    if (upstream.status === 404) return send(res, 404, { error: "この銘柄の株価データが見つかりません", symbol });
    if (!upstream.ok) return send(res, 502, { error: `取得失敗 (${upstream.status})` });
    const data = await upstream.json();
    const result = data && data.chart && Array.isArray(data.chart.result) ? data.chart.result[0] : null;
    const meta = result && result.meta ? result.meta : {};
    const ts = result && Array.isArray(result.timestamp) ? result.timestamp : [];
    const closes = result && result.indicators && result.indicators.quote && result.indicators.quote[0] ? result.indicators.quote[0].close || [] : [];
    const pairs = [];
    for (let i = 0; i < ts.length; i++) {
      const c = closes[i];
      if (typeof c === "number" && Number.isFinite(c)) pairs.push([new Date((ts[i] + (meta.gmtoffset || 0)) * 1000).toISOString().slice(0, 10), Math.round(c * 100) / 100]);
    }
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=21600");
    return send(res, 200, { symbol, currency: meta.currency || (symbol.endsWith(".T") ? "JPY" : "USD"), moves: movesAround(pairs, dates), source: "Yahoo Finance（遅延）" });
  } catch (e) {
    return send(res, 502, { error: "株価サーバーへの接続に失敗しました" });
  }
}
