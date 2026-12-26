/* 画面のテスト: 遊び(今日のおねがい・スタンプ・実績の進み具合・牧場のふれあい) */
import assert from "node:assert/strict";
import { openApp, openTab, overflowX, runAll, makeStock } from "./ui-helper.mjs";
await runAll([
  ["今日のおねがいをかなえるとスタンプが付き、読み直しても残る。1日1つ", async () => {
    const page = await openApp({ width: 320, stocks: [makeStock(0, { name: "おねがいの会社", triggers: ["前提"], lastTriggerCheck: "2099-01-01", lastResearch: "" })] });
    const strip = page.getByRole("button", { name: /今日の研究/ });
    assert.match(await strip.innerText(), /🎯/); await strip.click();
    const card = page.locator("[data-wish]"); await card.getByText("今日のおねがい").first().waitFor();
    assert.equal(await card.locator('[data-stamp="on"]').count(), 0);
    assert.ok(await overflowX(page) <= 0);
    await card.getByRole("button", { name: "会いにいく" }).click();
    const inp = page.locator("[data-overlay] input").last(); await inp.fill("月次を確認"); await inp.press("Enter");
    await page.getByLabel("閉じる").click();
    await card.getByText("かなった！").waitFor();
    assert.equal(await card.locator('[data-stamp="on"]').count(), 1);
    await page.reload(); await strip.click(); await card.locator('[data-stamp="on"]').first().waitFor();
    assert.equal(await card.locator('[data-stamp="on"]').count(), 1);
    assert.deepEqual(page.errors, []);
  }],
  ["実績に進み具合が出て、幅320でもはみ出さない", async () => {
    const page = await openApp({ width: 320, stocks: [makeStock(0, { noteCount: 7 }), makeStock(1, { noteCount: 5 })] });
    await page.getByRole("button", { name: /🎖 \d+\/18/ }).last().click();
    assert.match(await page.locator('[data-prog="col10"]').innerText(), /2\/10銘柄（あと8）/);
    assert.match(await page.locator('[data-prog="note10"]').innerText(), /🥉[\s\S]*12\/50件（あと38）/);
    assert.ok(await overflowX(page) <= 0); assert.deepEqual(page.errors, []);
  }],
  ["牧場: 1回目のタップでふれあい、もう一度で詳細", async () => {
    const page = await openApp({ stocks: [makeStock(0, { name: "なかまの会社", lastResearch: "2026-12-20" })] });
    await openTab(page, "牧場");
    const cv = page.locator("canvas").first(); await cv.waitFor(); await cv.scrollIntoViewIfNeeded(); await page.waitForTimeout(700);
    const hit = () => cv.evaluate((c) => { const h = (c._hitRects || []).find((x) => !x.low), b = c.getBoundingClientRect(); return h && [b.left + h.x + h.w / 2, b.top + h.y + h.h / 2]; });
    const tap = async () => { const p = await hit(); assert.ok(p); await page.mouse.click(...p); };
    await tap(); assert.equal(await cv.getAttribute("data-poke"), "t0"); assert.equal(await page.locator("[data-overlay]").count(), 0);
    await page.waitForTimeout(300); await tap(); await page.locator("[data-overlay]").getByText("なかまの会社").first().waitFor();
    assert.deepEqual(page.errors, []);
  }],
]);
