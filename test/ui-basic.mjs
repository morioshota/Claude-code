/* 画面のテスト: ふだんの操作(詳細の開け閉め・登録・メモ・売買の記録・ボタンの重なり) */
import assert from "node:assert/strict";
import { openApp, runAll, makeStock, stored, openCard, openTab, overlaps, overflowX } from "./ui-helper.mjs";

const stocks = [makeStock(0, { name: "とても長い名前のテスト株式会社ホールディングス" }), makeStock(1), makeStock(2, { status: "sold", soldAt: "2026-06-01", sellPrice: 1200 })];

await runAll([
  ["休み明け: 新しい取引のない米国株は、今日の合計に入れず、最後の日付を書く", async () => {
    const page = await openApp({ stocks: [makeStock(0, { name: "日本の会社" }), makeStock(1, { name: "米国の会社", code: "VOO", shares: 1, avgPrice: 900 })], width: 320 });
    await page.route("**/api/quote**", (r) => { const u = decodeURIComponent(r.request().url()), fx = u.includes("JPY=X"), us = u.includes("VOO"); return r.fulfill({ json: { symbol: "X", close: fx ? 150 : 1050, prevClose: 1030, date: us ? "2026-12-24" : "2026-12-28", time: us ? "13:00" : "10:00", jst: us ? "2026-12-25 03:00" : "2026-12-28 10:00", currency: us ? "USD" : "JPY", source: "テスト" } }); });
    await page.evaluate(() => Object.keys(localStorage).filter((k) => /quote/.test(k)).forEach((k) => localStorage.removeItem(k))); await openTab(page, "今日");
    await page.locator("[data-day-stale]").getByText("米国株は新しい取引がないため、合計に入れていません（最後は12/24）").waitFor(); assert.match(await page.locator("body").innerText(), /今日の損益[\s\S]*?\+2,000円[\s\S]*?日本株だけ/); assert.ok(await overflowX(page) <= 0);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/stale.png` });
    await page.getByRole("button", { name: "▼ くわしく見る" }).click(); assert.match(await page.locator('[data-day-total="USD"]').innerText(), /12\/24 の取引・日本時間 12\/25 03:00 時点/); assert.ok(await overflowX(page) <= 0);
    await openTab(page, "分析"); assert.match(await page.locator("[data-comb-day]").innerText(), /\+2,000円[\s\S]*日本 12\/28 の値動き[\s\S]*最後は12\/24/); assert.ok(await overflowX(page) <= 0);
    await openTab(page, "図鑑"); assert.match(await page.locator("body").innerText(), /（12\/24・前回）/); assert.ok(await overflowX(page) <= 0); assert.deepEqual(page.errors, []);
  }],
  ["日本が休みで米国だけ開いた日(大みそか): 日本株と積立は合計に入れず、灰色の「前回」で出す", async () => {
    const page = await openApp({ stocks: [makeStock(0, { name: "日本の会社", shares: 20000 }), makeStock(1, { name: "米国の会社", code: "VOO", shares: 1000, avgPrice: 900 })], width: 320 });
    await page.route("**/api/quote**", (r) => { const u = decodeURIComponent(r.request().url()), fx = u.includes("JPY=X"), us = u.includes("VOO"); return r.fulfill({ json: { symbol: "X", close: fx ? 150 : us ? 1020 : 1050, prevClose: 1030, date: us ? "2026-12-31" : "2026-12-30", time: us ? "16:00" : "15:30", jst: us ? "2027-01-01 06:00" : "2026-12-30 15:30", currency: us ? "USD" : "JPY", source: "テスト" } }); });
    await page.route("**/api/fund**", (r) => r.fulfill({ json: { points: [["2026-12-28", 20000], ["2026-12-29", 20100], ["2026-12-30", 20200]] } }));
    await page.evaluate(() => { Object.keys(localStorage).filter((k) => /quote/.test(k)).forEach((k) => localStorage.removeItem(k)); localStorage.setItem("kabu-funds-v1", JSON.stringify({ tx: [{ id: "x1", date: "2026-12-28", fund: "m253425", name: "見本のファンド", kind: "buy", units: 500000, nav: 20000, amount: 1000000 }], plans: [] })); });
    await page.reload(); await page.getByText("トレーナーLv").waitFor(); await openTab(page, "今日");
    await page.locator("[data-day-stale]").getByText("日本株は新しい取引がないため、合計に入れていません（最後は12/30）").waitFor(); const t = await page.locator("body").innerText();
    assert.match(t, /今日の損益[\s\S]*?-1,500,000円[\s\S]*?米国株だけ[\s\S]*?12\/30・前回[\s\S]*?\+400,000円/); assert.match(t, /積立（12\/30・前回）[\s\S]*積立は新しい基準価額がないため、合計に入れていません（最後は12\/30）/); assert.ok(await overflowX(page) <= 0);
    assert.deepEqual(await page.locator("[data-lit]").allInnerTexts(), ["🇺🇸 米国株（12/31）"]); if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/stale-jp.png` }); 
    await openTab(page, "図鑑"); const cell = (k) => page.locator(`[data-cell="${k}-2"]`).innerText(); assert.match(await page.locator("[data-total-day]").innerText(), /今日 -1,500,000円/); assert.match(await cell("JPY"), /\+400,000円[\s\S]*12\/30・前回/); assert.match(await cell("USD"), /-\$10,000[\s\S]*（12\/31）/); assert.match(await cell("fund"), /12\/30・前回/);
    assert.deepEqual(await page.locator("[data-lit-day]").evaluateAll((l) => l.map((e) => e.dataset.cell)), ["USD-2"]); assert.ok(await overflowX(page) <= 0); if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/dex-jp.png`, clip: { x: 0, y: 0, width: 320, height: 420 } });
    await page.getByLabel("保有資産をくわしく").click(); if (process.env.SHOT) await page.locator("[data-open-assets]").screenshot({ path: `${process.env.SHOT}/open-jp.png` }); assert.match(await page.locator('[data-asset-block="JPY"]').innerText(), /12\/30 の増減・前回/); assert.deepEqual(await page.locator("[data-open-assets] [data-lit]").allInnerTexts(), ["直近の増減", "12/31 の増減"]); assert.ok(await overflowX(page) <= 0); await page.getByRole("button", { name: "▲ たたむ", exact: true }).click(); await page.locator("[data-total-day]").click(); await page.getByText("📅 今日の損益").waitFor();
    await openTab(page, "分析"); await page.locator('[data-asset-tab="all"]').click(); await page.getByText(/今日の増減に、日本株は新しい取引がないため[\s\S]*積立は新しい基準価額がないため/).first().waitFor(); assert.ok(await overflowX(page) <= 0);
    assert.deepEqual(page.errors, []);
  }],
  ...[320, 393].map((width) => [`米国株のドル⇄円: どの画面でもその場で切り替わり、枠の高さもスクロールも動かない（幅${width}）`, async () => {
    const page = await openApp({ stocks: [makeStock(0, { name: "日本の会社" }), makeStock(1, { name: "米国の会社", code: "VOO", shares: 10, avgPrice: 900 })], width });
    const btn = (box) => page.locator(`${box} [data-cur-btn]`).first(), H = () => page.evaluate(() => [document.documentElement.scrollHeight, window.scrollY]), shot = (n) => process.env.SHOT && page.screenshot({ path: `${process.env.SHOT}/cur-${width}-${n}.png` });
    const flip = async (box, before, after) => { await page.evaluate(() => document.fonts.ready); await btn(box).scrollIntoViewIfNeeded(); await page.waitForTimeout(600); const h = await H(); assert.match(await page.locator(box).first().innerText(), before); await btn(box).click(); assert.match(await page.locator(box).first().innerText(), after); await page.waitForTimeout(350); assert.deepEqual(await H(), h, box); assert.ok(await overflowX(page) <= 0); };
    await btn("[data-fold]").waitFor(); await flip("[data-fold]", /\$10,500[\s\S]*\+\$1,500[\s\S]*\+\$200/, /1,575,000円[\s\S]*\+225,000円[\s\S]*\+30,000円/); assert.equal(await page.locator("[data-day-total]").count(), 0); await shot("dex"); // 1ドル=150円
    await page.reload(); await page.getByText("トレーナーLv").waitFor(); await page.locator("[data-fold]").getByText("1,575,000円").waitFor(); // 端末に覚える
    await page.getByLabel("保有資産をくわしく").click(); await flip('[data-asset-block="USD"]', /1,575,000円/, /\$10,500/);
    await openTab(page, "今日"); await page.getByText("+$200（").first().waitFor(); await page.getByRole("button", { name: "🔄 更新" }).waitFor(); await page.waitForTimeout(200); const body = () => page.locator("body").innerText(); assert.match(await body(), /\+\$200（/); const h = await H();
    await page.locator("[data-cur-btn]").first().click(); assert.match(await body(), /\+30,000円（\+1\.9%）/); assert.match(await body(), /\$1,030 → \$1,050/); assert.match(await body(), /評価額 1,575,000円/); assert.deepEqual(await H(), h); assert.ok(await overflowX(page) <= 0);
    await page.waitForTimeout(350); await shot("today"); await page.locator("[data-cur-btn]").last().click(); assert.match(await body(), /\+\$200（/); assert.deepEqual(await H(), h); await page.getByRole("button", { name: "▼ くわしく見る" }).click(); await flip('body:has([data-day-total="USD"])', /\+\$200/, /30,000円/);
    await openTab(page, "分析"); const fold = page.locator("[data-stock-top]").getByLabel("保有資産をくわしく"); await fold.click(); await flip('[data-stock-cur="USD"]', /1,575,000円/, /\$10,500/); await page.getByLabel("始めてからの損益をくわしく").click(); await flip('[data-life-cur="USD"]', /\+\$1,500/, /\+225,000円/); await shot("ana");
    const hist = page.locator(".kzGlassPanel", { hasText: "📈 個別株の推移" }), hb = page.locator("[data-hist-cur] [data-cur-btn]"); await hist.getByRole("button", { name: "🇺🇸 米国株" }).click(); await hb.scrollIntoViewIfNeeded(); await page.waitForTimeout(350);
    for (const by of ["この期間の損益", "含み損益", "構成比"]) { await hist.getByRole("button", { name: by, exact: true }).last().click(); if (await hb.getAttribute("aria-pressed") === "true") await hb.click(); await hb.scrollIntoViewIfNeeded(); await page.waitForTimeout(320); const h1 = await H(); assert.match(await page.locator("[data-asset-read]").innerText(), /\$10,500/); assert.match(await hist.locator("svg").first().innerHTML(), />\$[\d.]+k</); await hb.click(); assert.match(await page.locator("[data-asset-read]").innerText(), /1,575,000円[\s\S]*取得額 1,350,000円/); assert.match(await hist.locator("svg").first().innerHTML(), />[\d.]+万</); await page.waitForTimeout(320); assert.deepEqual(await H(), h1, by); assert.ok(await overflowX(page) <= 0); } await shot("hist");
    await openTab(page, "図鑑"); await openCard(page, "米国の会社"); const txt = () => page.locator("body").innerText(), db = page.getByLabel(/^米国株を(ドル|円)で表示$/).last(); await page.getByText("取得額 1,350,000円").waitFor(); assert.match(await txt(), /平均 \$900/); await page.waitForTimeout(350); await shot("detail"); const top = async () => (await page.getByText("① 確認事項").boundingBox()).y, y0 = await top(); await db.click(); await page.getByText("取得額 $9,000").waitFor(); await page.waitForTimeout(320); assert.equal(await top(), y0); assert.deepEqual(page.errors, []);
  }]),
  ...[320, 393].map((width) => [`アルバムもドル⇄円で切り替わり、日本株→米国株の順。高さは動かない（幅${width}）`, async () => {
    const sale = { status: "sold", buyDate: "2026-02-10", soldAt: "2026-10-01", avgPrice: 180.5, sellPrice: 226.4, shares: 20, sellShares: 20 };
    const page = await openApp({ stocks: [makeStock(0, { name: "米国の卒業生", code: "AAPL", ...sale }), makeStock(1, { name: "日本の卒業生", ...sale, avgPrice: 1000, sellPrice: 1300 })], width });
    await openTab(page, "アルバム"); await page.locator('[data-album-total="USD"] [data-cur-btn]').waitFor(); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(900);
    assert.deepEqual(await page.locator("[data-album-total]").evaluateAll((l) => l.map((e) => e.dataset.albumTotal)), ["JPY", "USD"]); const H = () => page.evaluate(() => document.documentElement.scrollHeight), h = await H(), both = async () => `${await page.locator('[data-album-total="USD"]').innerText()}|${await page.locator('[data-trade-sum="USD"]').first().innerText()}`;
    assert.match(await both(), /\+\$918[\s\S]*\|[\s\S]*\+\$918/); await page.locator('[data-trade-sum="USD"] [data-cur-btn]').first().click(); assert.match(await both(), /\+137,700円[\s\S]*\|[\s\S]*\+137,700円[\s\S]*\$180\.5 → \$226\.4/); await page.waitForTimeout(320); assert.equal(await H(), h); assert.ok(await overflowX(page) <= 0); assert.ok(Math.min(...await page.locator("[data-trade-sum] [data-fit] > span").evaluateAll((l) => l.map((e) => parseFloat(getComputedStyle(e).fontSize)))) >= 11); assert.deepEqual(page.errors, []);
  }]),
  ["入力欄の字は16px以上（小さいとiPhoneが画面を拡大する）", async () => {
    const page = await openApp({ stocks }); await page.getByRole("button", { name: /ゲット/ }).first().click(); const sizes = await page.locator("input:visible, textarea:visible, select:visible").evaluateAll((l) => l.map((e) => parseFloat(getComputedStyle(e).fontSize))); assert.ok(sizes.length > 5 && Math.min(...sizes) >= 16, `${sizes}`);
  }],
  ["詳細を開いて閉じられる。✕とうら面が名前に被らず、スクロールしても残る", async () => {
    const page = await openApp({ stocks });
    await openCard(page, "とても長い名前");
    const close = page.getByLabel("閉じる"), name = page.locator("[data-overlay]").getByText("とても長い名前").first();
    assert.equal(await overlaps(close, name), false);
    assert.equal(await overlaps(page.getByTitle("カードを裏返す"), name), false);
    const y0 = await page.evaluate(() => scrollY);
    await page.locator("[data-overlay]").evaluate((e) => { e.scrollTop = 800; });
    assert.ok((await close.boundingBox()).y < 60);
    assert.equal(await page.evaluate(() => scrollY), y0); // 裏の図鑑は動かない
    await close.click();
    assert.equal(await page.locator("[data-overlay]").count(), 0);
    assert.deepEqual(page.errors, []);
  }],
  ["銘柄を登録すると、読み直しても残っている", async () => {
    const page = await openApp({ stocks });
    await page.getByRole("button", { name: "＋ ゲット" }).click();
    const f = page.locator("[data-overlay]");
    await f.locator("input").nth(0).fill("新しい会社"); await f.locator("input").nth(1).fill("9999");
    await page.getByRole("button", { name: "ゲットする" }).click();
    await page.locator(".kzCardRoot", { hasText: "新しい会社" }).waitFor();
    await page.reload();
    await page.locator(".kzCardRoot", { hasText: "新しい会社" }).waitFor();
    assert.equal((await stored(page)).length, 4);
  }],
  ["買い増しを記録すると、株数と平均取得単価が計算し直される", async () => {
    const page = await openApp({ stocks });
    await openCard(page, "テスト2");
    await page.getByRole("button", { name: "買い増しを記録" }).click();
    const box = page.locator(".kzSecWrap", { hasText: "📒 売買の記録" }).last();
    await box.locator('input[inputmode="decimal"]').nth(0).fill("100"); await box.locator('input[inputmode="decimal"]').nth(1).fill("2000");
    await box.getByRole("button", { name: "記録する", exact: true }).click();
    await box.getByText("いま 200株").waitFor();
    const s = (await stored(page))[1];
    assert.deepEqual([s.shares, s.avgPrice, s.trades.length], [200, 1500, 2]);
  }],
  ...[[320, true], [320, false], [393, true], [393, false]].map(([w, font]) => [`桁の大きい金額でも、枠から文字がはみ出さない（幅${w}${font ? "" : "・フォントが読めないとき"}）`, async () => {
    const big = [makeStock(0, { name: "大きい会社", shares: 98765.43, avgPrice: 820.55, dividends: [{ id: "d", date: "2026-06-01", amount: 1234567 }] }), makeStock(1, { name: "ドルの会社", code: "VOO", shares: 1234.56, avgPrice: 2345.67 })];
    const page = await openApp({ stocks: big, width: w, font });
    const check = async (where) => {
      const bad = await page.locator("[data-fit]").evaluateAll((l) => l.filter((e) => e.offsetParent && e.firstElementChild.getBoundingClientRect().width > e.getBoundingClientRect().width + 0.5).map((e) => e.textContent));
      const px = await page.locator("[data-fit] > span").evaluateAll((l) => Math.min(...l.filter((e) => e.offsetParent).map((e) => parseFloat(getComputedStyle(e).fontSize))));
      assert.deepEqual(bad, [], where); assert.ok(px >= (w < 360 ? 6.5 : 8), `${where}: 文字が小さすぎる ${px}px`);
    };
    await page.waitForTimeout(500); await check("図鑑の上");
    for (const n of ["大きい会社", "ドルの会社"]) { await openCard(page, n); await page.getByText("含み損益", { exact: true }).last().waitFor(); await check(n); await page.getByLabel("閉じる").click(); }
    await openTab(page, "分析"); await page.waitForTimeout(500);
    assert.equal(await page.locator("[data-stock-top]").count(), 1); assert.equal(await page.locator("[data-life-pnl]").count(), 1); await check("分析"); assert.ok(await overflowX(page) <= 0);
  }]),
  ["分析タブの保有資産・始めてからの損益は、押すと開いてたためる", async () => {
    const page = await openApp({ stocks }); await openTab(page, "分析");
    await page.getByLabel("始めてからの損益をくわしく").click(); await page.getByText("確定した損益（売却").waitFor();
    await page.getByRole("button", { name: "▲ たたむ" }).click(); await page.getByLabel("始めてからの損益をくわしく").waitFor();
    await page.locator("[data-stock-top]").getByText("含み益 ").waitFor(); // 円だけなら内わけは最初から見える(円とドルのときは ui-analysis)
    assert.deepEqual(page.errors, []);
  }],
  ["クイックメモを書くと保存され、Lvが上がる", async () => {
    const page = await openApp({ stocks });
    await openCard(page, "テスト2");
    await page.getByPlaceholder("例: 決算発表は8/8").fill("テストのメモ");
    await page.getByRole("button", { name: "＋記録" }).click();
    await page.getByText("研究度（調査0・メモ1）").waitFor();
    assert.equal((await stored(page))[1].logs[0].text, "テストのメモ");
  }],
  ...[320, 393].flatMap((w) => ["図鑑", "今日", "牧場", "分析", "アルバム"].map((t) => [`${t}タブ: 幅${w}で横にはみ出さず、エラーも出ない`, async () => {
    const page = await openApp({ stocks, width: w });
    await openTab(page, t);
    await page.waitForTimeout(800);
    assert.ok(await overflowX(page) <= 0, `${await overflowX(page)}px はみ出し`);
    assert.deepEqual(page.errors, []);
  }])),
]);
