/* 画面のテスト(ui-*.mjs)の共通部品: ビルドしたアプリを本物のブラウザ(Chromium)で、iPhoneの大きさで開く。
   株価などのAPIは決まった値を返す偽物に差し替える(外へは通信しない)。データはブラウザの中だけの見本。
   Playwright の場所は環境変数 PLAYWRIGHT で変えられる */
import { preview } from "vite";
import { findFund, searchFunds } from "../api/fund.js";
const { chromium } = await import(process.env.PLAYWRIGHT || "/opt/node22/lib/node_modules/playwright/index.mjs");

export const makeStock = (i, extra = {}) => ({
  id: `t${i}`, no: i + 1, name: `テスト${i + 1}`, code: String(1301 + i * 7), market: "東証プライム", type: "build", status: "hold",
  shares: 100, avgPrice: 1000, buyDate: "2026-01-05", hypothesis: "", bullets: [], risks: [], triggers: [], logs: [], noteCount: 0, lastResearch: "", ...extra,
});

const server = await preview({ preview: { port: 5199, strictPort: false }, logLevel: "error" });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch();
let failed = 0;

export async function openApp({ stocks, notes = {}, width = 393, font = true }) {
  const ctx = await browser.newContext({ viewport: { width, height: 852 }, deviceScaleFactor: Number(process.env.DSF || 1), // 人に見せる絵は DSF=2
    isMobile: true, hasTouch: true, serviceWorkers: "block", locale: "ja-JP", timezoneId: "Asia/Tokyo" });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  if (!font) await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.route("**/api/**", (r) => {
    const u = decodeURIComponent(r.request().url());
    if (u.includes("/api/chart") && !u.includes("around")) { // 1年で1000→1050へ動く終値(銘柄ごとに少しずらす)
      const seed = /symbol=([^&]+)/.exec(u)[1].split("").reduce((a, c) => a + c.charCodeAt(0), 0);
      const points = Array.from({ length: 120 }, (_, i) => [new Date(Date.parse("2026-12-24") - (119 - i) * 3 * 864e5).toISOString().slice(0, 10), Math.round((1050 - (119 - i) * 0.42 + 60 * Math.sin(i / 9 + seed) * ((119 - i) / 119)) * 100) / 100]);
      return r.fulfill({ json: { symbol: "X", currency: /symbol=([0-9][0-9A-Z]{3}\.T|\^N225)/.test(u) ? "JPY" : "USD", range: "1y", points, source: "テスト" } });
    }
    if (u.includes("/api/fund")) { // 🌳積立: 基準価額は毎日少しずつ上がる見本。名前は本物の対応表で調べる
      if (r.request().method() === "POST") { const b = r.request().postDataJSON(); return r.fulfill({ json: b.names ? { found: Object.fromEntries(b.names.map((n) => [n, findFund(n)]).filter((x) => x[1])) } : { list: searchFunds(b.q) } }); }
      return r.fulfill({ json: { points: Array.from({ length: 1100 }, (_, i) => [new Date(Date.parse("2023-12-22") + i * 864e5).toISOString().slice(0, 10), 20000 + i * 10]) } });
    }
    if (!u.includes("/api/quote")) return r.fulfill({ status: 404, json: {} });
    const fx = u.includes("JPY=X"), jp = /symbol=[0-9][0-9A-Z]{3}\.T/.test(u);
    return r.fulfill({ json: { symbol: "X", close: fx ? 150 : 1050, prevClose: 1030, date: "2026-12-24", time: "15:00", currency: jp || fx ? "JPY" : "USD", source: "テスト" } });
  });
  // はじめの1回だけ入れる(読み直したあとも、保存した内容が残っているか確かめられるように)
  await page.addInitScript(([s, n]) => {
    if (localStorage.getItem("ui-test")) return;
    localStorage.setItem("ui-test", "1"); localStorage.setItem("kabu-sound", "0");
    localStorage.setItem("kabu-zukan-v1", JSON.stringify({ stocks: s }));
    Object.entries(n).forEach(([id, v]) => localStorage.setItem(`kabu-notes:${id}`, JSON.stringify(v)));
  }, [stocks, notes]);
  await page.goto(url);
  await page.getByText("トレーナーLv").waitFor();
  return page;
}
export const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("kabu-zukan-v1")).stocks);
export const openCard = (page, name) => page.locator(".kzCardRoot", { hasText: name }).first().click();
/* タブを開く。⚠ 「今日」「分析」はヘッダーの保有資産などにも出てくる字なので、タブのボタンだけを見る */
export const openTab = (page, name) => page.locator(".kzBtn", { hasText: new RegExp(`^[^ぁ-んァ-ヶ一-龠]+${name}$`) }).click();
/* 2つの部品が重なっていないか */
export const overlaps = async (a, b) => {
  const [p, q] = [await a.boundingBox(), await b.boundingBox()];
  return p.x < q.x + q.width && q.x < p.x + p.width && p.y < q.y + q.height && q.y < p.y + p.height;
};
/* 画面が横にはみ出していないか(はみ出した幅px) */
export const overflowX = (page) => page.evaluate(() => {
  const el = document.querySelector("[data-overlay]") || document.documentElement;
  return el.scrollWidth - el.clientWidth;
});

/* cases = [[題名, async 関数]]。4つずつ同時に動かす(一度に全部だと、画面が重くて操作が間に合わないことがある) */
export async function runAll(cases) {
  const queue = [...cases];
  const worker = async () => { while (queue.length) { const [title, fn] = queue.shift();
    try { await fn(); console.log("ok  ", title); } catch (e) { failed++; console.log("FAIL", title, "\n     ", String(e.message).split("\n").slice(0, 14).join("\n      ")); }
  } };
  await Promise.all(Array.from({ length: 4 }, worker));
  await browser.close();
  await new Promise((r) => server.httpServer.close(r));
  process.exit(failed ? 1 : 0);
}
