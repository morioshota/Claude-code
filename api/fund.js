/*
 * 投資信託の基準価額 (Vercel Serverless Function)  2026-12末
 *   GET  /api/fund?id=m253425        → { id, name, points:[["YYYY-MM-DD", 値段]...], source }
 *   POST /api/fund {names:[..]}      → { found:{名前: {id,name}} }   CSVのファンド名 → id
 *   POST /api/fund {q:"オルカン"}    → { list:[{id,name}] }          手で足すときの検索
 * 取得元: m=三菱UFJアセットマネジメント(ファンドのページの「設定来データ」・投信情報API) / r=楽天投信投資顧問(「基準価額のデータダウンロード」)
 * ⚠ 両社とも転載・二次配布は不可。オーナー個人が見るためだけに使う(対応表にあるファンドだけを返す・一覧の配布はしない)
 */
import { FUND_CATALOG } from "../src/data/fundCatalog.js";
import { nameKey, nfkc } from "../src/lib/funds.js";

const NAMES = new Map(FUND_CATALOG), KEYS = FUND_CATALOG.map(([id, name]) => ({ id, name, key: nameKey(name) }));
const UA = { "User-Agent": "Mozilla/5.0 (compatible; kabu-dex/1.0; personal use)" };
const ALIAS = { オルカン: "オール・カントリー", sp500: "s&p500" };

export const findFund = (name) => {
  const k = nameKey(name); if (k.length < 4) return null;
  const same = KEYS.find((x) => x.key === k); if (same) return { id: same.id, name: same.name };
  // CSV側に愛称が付く・省かれることがある(「…ファンド(楽天・VTI)」)。前から一致するうち、いちばん長いもの
  const near = KEYS.filter((x) => (k.startsWith(x.key) && x.key.length >= 8) || (x.key.startsWith(k) && k.length >= 10)).sort((a, b) => Math.abs(a.key.length - k.length) - Math.abs(b.key.length - k.length));
  return near.length ? { id: near[0].id, name: near[0].name } : null;
};
export const searchFunds = (q) => {
  const words = nfkc(q).split(" ").filter(Boolean).map((w) => nameKey(ALIAS[w.toLowerCase()] || w)).filter(Boolean);
  if (!words.length) return [];
  return KEYS.filter((x) => words.every((w) => x.key.includes(w))).sort((a, b) => (b.name.includes("Slim") - a.name.includes("Slim")) || a.name.length - b.name.length).slice(0, 20).map(({ id, name }) => ({ id, name }));
};

/* CSV本文 → 点。最近400日は毎日、それより前は週1つに間引く(送る量を減らす) */
export const thinPoints = (text) => {
  const pts = [];
  String(text).split(/\r?\n/).forEach((l) => { const [d, v] = l.replace(/"/g, "").split(","); const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(d || ""); if (m && Number(v) > 0) pts.push([`${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`, Number(v)]); });
  pts.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (!pts.length) return pts;
  const cut = new Date(Date.parse(pts[pts.length - 1][0]) - 400 * 864e5).toISOString().slice(0, 10);
  return pts.filter((p, i) => p[0] >= cut || i % 5 === 0);
};
export async function fundPrices(id) {
  if (!NAMES.has(id)) return null;
  const url = id[0] === "m" ? `https://www.am.mufg.jp/fund_file/setteirai/${id.slice(1)}.csv` : `https://www.rakuten-toushin.co.jp/assets/csv/chart_${id.slice(1)}.csv`;
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(String(r.status));
  return thinPoints(new TextDecoder("shift_jis").decode(await r.arrayBuffer()));
}

const send = (res, status, body, cache = "no-store") => { res.statusCode = status; res.setHeader("Content-Type", "application/json"); res.setHeader("Cache-Control", cache); res.end(JSON.stringify(body)); };
const readBody = async (req) => {
  if (req.body && typeof req.body === "object") return req.body;
  try { if (typeof req.body === "string") return JSON.parse(req.body); const c = []; for await (const x of req) c.push(x); return JSON.parse(Buffer.concat(c).toString("utf8") || "{}"); } catch (e) { return {}; }
};
export default async function handler(req, res) {
  if (req.method === "POST") {
    const b = await readBody(req);
    if (b.q !== undefined) return send(res, 200, { list: searchFunds(String(b.q).slice(0, 60)) });
    const names = Array.isArray(b.names) ? b.names.slice(0, 80).map((n) => String(n).slice(0, 120)) : [];
    return send(res, 200, { found: Object.fromEntries(names.map((n) => [n, findFund(n)]).filter(([, v]) => v)) });
  }
  if (req.method !== "GET") return send(res, 405, { error: "GETかPOSTのみ" });
  const id = new URL(req.url, "http://localhost").searchParams.get("id") || "";
  if (!NAMES.has(id)) return send(res, 404, { error: "このファンドの基準価額は自動で取れません" });
  try {
    const points = await fundPrices(id);
    if (!points || !points.length) return send(res, 502, { error: "基準価額を読めませんでした" });
    return send(res, 200, { id, name: NAMES.get(id), points, source: id[0] === "m" ? "三菱UFJアセットマネジメント" : "楽天投信投資顧問" }, "public, s-maxage=1800, stale-while-revalidate=21600");
  } catch (e) { return send(res, 502, { error: "基準価額を取得できませんでした" }); }
}
