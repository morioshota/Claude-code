/* 画面のテスト: 遊び(今日のおねがい・スタンプ・実績の進み具合・牧場のふれあい) */
import assert from "node:assert/strict";
import { stored, openCard, openApp, openTab, overflowX, runAll, makeStock } from "./ui-helper.mjs";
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
  ["転生: 【進化】か【演出】を選んでから引き、選んだほうだけが変わる。確率も見られる", async () => {
    const page = await openApp({ width: 320, stocks: [makeStock(0, { name: "転生の会社", noteCount: 12, rebornSpent: 0, evoPattern: "horns", evoFx: "sakura", evoFxBest: "rare" })] });
    await page.evaluate(() => { Math.random = () => 0.02; }); // いつも超レア。何回呼ばれても同じ
    await openCard(page, "転生の会社"); const ov = page.locator("[data-overlay]").first();
    await ov.getByText("転生の確率").click(); await ov.locator('[data-odds="ultra"]').getByText("5%").first().waitFor(); await ov.getByText(/各11\.1%/).waitFor(); assert.ok(await overflowX(page) <= 0);
    await ov.locator('[data-reborn="fx"]').click();
    const st = page.locator("[data-stage]"); await st.waitFor(); await st.getByRole("button", { name: /スキップ/ }).click(); await st.getByText("テンセイ！").waitFor(); await st.click({ position: { x: 20, y: 20 } });
    const ok = page.getByRole("button", { name: /これで決定/ }); await page.locator('[data-pick="fx-new"]').waitFor(); assert.equal(await ok.count(), 0); assert.equal(await page.locator('[data-pick="look-new"]').count(), 0); assert.ok(await overflowX(page) <= 0);
    await page.locator('[data-pick="fx-new"]').click(); await ok.click(); await page.locator('[data-pick="fx-new"]').waitFor({ state: "detached" });
    const s = (await stored(page))[0]; assert.equal(s.evoPattern, "horns"); assert.notEqual(s.evoFx, "sakura"); assert.equal(s.evoFx, s.evoFxLog[0].kind); assert.equal(s.rebornSpent, 10); assert.equal(s.rebornOffer, undefined);
    // 【進化】: かざりだけが変わり、なごり・演出の記録はそのまま
    await ov.locator('[data-reborn="look"]').click(); await st.waitFor(); await st.getByRole("button", { name: /スキップ/ }).click(); await st.getByText("テンセイ！").waitFor(); await st.click({ position: { x: 20, y: 20 } });
    await page.locator('[data-pick="look-new"]').click(); assert.equal(await page.locator('[data-pick="fx-new"]').count(), 0); await ok.click(); await page.locator('[data-pick="look-new"]').waitFor({ state: "detached" });
    const s2 = (await stored(page))[0]; assert.notEqual(s2.evoPattern, "horns"); assert.equal(s2.evoFx, s.evoFx); assert.equal(s2.evoFxLog.length, 1); assert.equal(s2.rebornSpent, 20);
    await page.getByTitle("カードを裏返す").click(); await page.locator('[data-reborn-fx="1"]').waitFor(); await page.getByText("演出・かざりの確率").click(); await page.getByText(/1つあたり0\.5%/).first().waitFor(); assert.ok(await overflowX(page) <= 0);
    assert.deepEqual(page.errors, []);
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
