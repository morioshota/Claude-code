/* 画面のテスト: 絵まわり(タイプの背景・卒業写真・上に出す警告)。見た目の良し悪しではなく「出ているか・動きすぎないか」 */
import assert from "node:assert/strict";
import { openApp, openTab, openCard, runAll, makeStock } from "./ui-helper.mjs";
const types = ["cosmo", "metal", "spark", "build", "play", "drive", "life", "tech", "money", "market", "basket"];

await runAll([
  ["11タイプすべてに、ちがう背景が出る。背景は動かない", async () => {
    const page = await openApp({ stocks: types.map((type, i) => makeStock(i, { type, noteCount: 9, lastResearch: "2026-12-20" })) });
    const bg = await page.locator(".kzCardRoot .kzScene").evaluateAll((l) => l.map((e) => getComputedStyle(e).backgroundImage.split("url(")[1]));
    assert.equal(bg.length, 11); assert.equal(new Set(bg).size, 11);
    assert.equal(await page.evaluate(() => document.getAnimations().filter((a) => a.effect.target && a.effect.target.closest(".kzScene")).length), 0);
    await openCard(page, "テスト4");
    assert.equal(await page.locator("[data-overlay] .kzScene").count(), 1);
    await page.getByTitle("カードを裏返す").click();
    assert.equal(await page.locator("[data-overlay] .kzScene").count(), 0);
    assert.deepEqual(page.errors, []);
  }],
  ["卒業写真ができ、タップで詳細が開く", async () => {
    const page = await openApp({ stocks: types.map((type, i) => makeStock(i, { type, status: "sold", soldAt: "2026-06-01", sellPrice: 1200, noteCount: i })) });
    await openTab(page, "アルバム");
    await page.locator('[data-photo="ready"]').first().waitFor();
    await page.getByRole("button", { name: /卒業写真/ }).first().click();
    await page.locator("[data-overlay]").waitFor();
    assert.deepEqual(page.errors, []);
  }],
  ["🚨にげるライン・👀ねらいめラインは、お知らせを開かなくても上に出る", async () => {
    const page = await openApp({ stocks: [makeStock(0, { name: "超過の会社", avgPrice: 2000 }), makeStock(1, { name: "指値の会社", status: "watch", shares: "", avgPrice: "", plan: { step: "designed", entries: [{ label: "打診", price: 1060 }] } })] });
    await page.getByText("にげるラインを超えた銘柄が1件").waitFor();
    await page.getByText("ねらいめラインに近い・到達した銘柄").waitFor();
    assert.equal(await page.locator("[data-alert-line]").count(), 0);
    // ほかのタブでは1行。押すと開き、タブを替えるとまた1行
    for (const t of ["今日", "分析"]) {
      await openTab(page, t);
      const line = page.locator("[data-alert-line]");
      assert.match(await line.innerText(), /超過 1件[\s\S]*ねらいめ 1件/);
      assert.ok((await line.boundingBox()).height < 40);
      assert.equal(await page.getByText("にげるラインを超えた銘柄が1件").count(), 0);
      await line.click();
      await page.getByText("にげるラインを超えた銘柄が1件").waitFor();
      await page.getByText("売買の推奨ではありません", { exact: false }).first().waitFor();
    }
    assert.deepEqual(page.errors, []);
  }],
]);
