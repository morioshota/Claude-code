/* 画面のテスト: スクロール中に画面がガタつかないか(2026-12・今日タブがブレる不具合の再発防止)
   本物のブラウザ(Chromium)でアプリを開き、各タブを少しずつスクロールして
   「ページの高さが変わらない」「1コマで動いた量=スクロールした量」を確かめる。
   ⚠ iPhone(Safari)には、ずれを自動で打ち消すスクロールアンカーが無い。Chromiumでは切って条件をそろえる
   実行: npm run build && node test/ui-scroll.mjs （Playwright が要る。場所は PLAYWRIGHT で指定可） */
import { preview } from "vite";
const pwPath = process.env.PLAYWRIGHT || "/opt/node22/lib/node_modules/playwright/index.mjs";
const { chromium } = await import(pwPath);

const types = ["cosmo", "metal", "spark", "build", "play", "drive", "life", "tech", "money", "market", "basket"];
const stocks = Array.from({ length: 24 }, (_, i) => ({
  id: `t${i}`, no: i + 1, name: `テスト${i + 1}`, code: i % 5 === 4 ? ["VOO", "SPY", "AAA", "BBB", "CCC"][(i / 5) | 0] : String(1301 + i * 7),
  market: "東証プライム", type: types[i % types.length], status: i >= 18 ? "sold" : "hold",
  shares: 100, avgPrice: 1000, buyDate: "2026-06-01", ...(i >= 18 ? { soldAt: "2026-09-01", sellPrice: 1100, sellShares: 100 } : {}),
  hypothesis: "", bullets: [], risks: [], triggers: [], logs: [], noteCount: (i % 5) * 3, lastResearch: "2026-12-20", evoPattern: "aura", evoFx: "sakura",
}));

const server = await preview({ preview: { port: 5199, strictPort: false }, logLevel: "error" });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch();
let failed = 0;

const run = async (tab) => {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, serviceWorkers: "block" });
  const page = await ctx.newPage();
  await page.route("**/api/**", (r) => (r.request().url().includes("/api/quote")
    ? r.fulfill({ json: { symbol: "X", close: 1050, prevClose: 1030, date: "2026-12-24", time: "15:00", currency: /VOO|SPY|AAA|BBB|CCC/.test(r.request().url()) ? "USD" : "JPY" } })
    : r.fulfill({ status: 404, json: {} })));
  await page.addInitScript((s) => { localStorage.setItem("kabu-zukan-v1", JSON.stringify({ stocks: s })); }, stocks);
  await page.goto(url);
  await page.addStyleTag({ content: "html,body,*{overflow-anchor:none!important}" });
  await page.getByRole("button", { name: tab }).first().click();
  await page.waitForTimeout(1500);
  const r = await page.evaluate(async () => {
    const frame = () => new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f)));
    const H = () => document.documentElement.scrollHeight;
    const els = () => [...document.querySelectorAll(".kzSecFx, .kzCardRoot")];
    window.scrollTo(0, 0); await frame(); await frame();
    let hMin = H(), hMax = H(), jump = 0, y = 0;
    for (const dir of [1, -1]) for (let n = 0; n < 200; n++) {
      const list = els(), before = list.map((e) => e.getBoundingClientRect().top), y0 = scrollY;
      window.scrollBy(0, 45 * dir); await frame();
      const dy = scrollY - y0;
      list.forEach((e, i) => { const t = e.getBoundingClientRect().top; if (t > -200 && t < 1000) jump = Math.max(jump, Math.abs(t - before[i] + dy)); });
      hMin = Math.min(hMin, H()); hMax = Math.max(hMax, H()); y = Math.max(y, scrollY);
      if (dy === 0 && n > 3) break;
    }
    // 止めたあとも震えていないか
    let still = 0; const e = els().find((x) => x.getBoundingClientRect().top > 0) || els()[0];
    window.scrollTo(0, y * 0.6); await frame(); await frame();
    let p = e.getBoundingClientRect().top;
    for (let n = 0; n < 30; n++) { await frame(); const t = e.getBoundingClientRect().top; still = Math.max(still, Math.abs(t - p)); p = t; }
    return { items: els().length, scrolled: Math.round(y), off: document.querySelectorAll(".kzOff").length, anims: document.getAnimations().length, heightDiff: hMax - hMin, jump: Math.round(jump), still: Math.round(still) };
  });
  // カードは傾き(3D)のぶん外形がごくわずかに動くので3pxまでは許す
  const ok = r.items > 0 && r.scrolled > 100 && r.heightDiff <= 2 && r.jump <= 3 && r.still <= 3;
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", tab, JSON.stringify(r));
  await ctx.close();
};
await Promise.all(["図鑑", "今日", "分析", "アルバム"].map((t) => run(new RegExp(t)).catch((e) => { failed++; console.log("FAIL", t, e.message.split("\n")[0]); })));
await browser.close(); await new Promise((r) => server.httpServer.close(r));
process.exit(failed ? 1 : 0);
