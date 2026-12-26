/* 画面のテスト: 状態の切り替え・📖コレクション図鑑 */
import assert from "node:assert/strict";
import { openApp, runAll, makeStock, overflowX } from "./ui-helper.mjs";
const S = () => [
  makeStock(0, { name: "保有の会社", noteCount: 9, evoPattern: "hat", evoFx: "niji", evoFxBest: "ultra", evoFxLog: [{ stage: 2, kind: "sakura", date: "2026-12-01" }, { stage: 3, kind: "niji", date: "2026-12-02" }], shiny: true }),
  makeStock(1, { name: "見てる会社", status: "watch" }), makeStock(2, { name: "見てる会社2", status: "watch" }), makeStock(3, { name: "手放した会社", status: "sold", soldAt: "2026-11-01" })];

await runAll([
  ["保有・ウォッチ・リリースを1回押すだけで切り替えられる", async () => {
    const page = await openApp({ stocks: S(), width: 320 });
    const cards = page.locator(".kzCardRoot"), tab = (k) => page.locator(`[data-status="${k}"]`);
    assert.equal(await cards.count(), 4);
    for (const [k, n] of [["hold", 1], ["watch", 2], ["sold", 1], ["all", 4]]) { await tab(k).click(); assert.equal(await cards.count(), n); assert.match(await tab(k).innerText(), new RegExp(`${n}$`)); }
    assert.ok(await overflowX(page) <= 0);
    for (const k of ["all", "hold", "watch", "sold"]) assert.ok(await tab(k).evaluate((e) => e.scrollWidth <= e.clientWidth + 1), k);
    if (process.env.SHOT) { await page.setViewportSize({ width: 393, height: 852 }); await tab("watch").click(); await page.screenshot({ path: `${process.env.SHOT}/top.png` }); }
  }],
  ["種族・かざり・演出・とくべつの図鑑。押すとすぐ下に開き、演出は再生できる", async () => {
    const page = await openApp({ stocks: S(), width: process.env.SHOT ? 393 : 320 });
    await page.getByLabel("コレクション図鑑").click();
    const box = page.locator("[data-collection]"), tab = (k) => box.locator(`[data-ctab="${k}"]`).click(), detail = box.locator("[data-tile-detail]");
    const shot = async (n) => { if (process.env.SHOT) { await page.waitForTimeout(300); await page.screenshot({ path: `${process.env.SHOT}/${n}.png` }); } assert.ok(await overflowX(page) <= 0, n); };
    assert.equal(await box.locator("[data-tile]").count(), 66);
    await box.locator('[data-tile][data-got="1"]').first().click(); await detail.getByText("この種族の銘柄").waitFor(); await shot("c1");
    await tab("kinds"); assert.equal(await box.locator("[data-tile]").count(), 10); assert.equal(await box.locator('[data-got="1"]').count(), 1);
    await box.locator('[data-tile="hat"]').click(); await detail.getByText("まほうのぼうし").waitFor(); await shot("c2");
    await tab("fx"); assert.equal(await box.locator("[data-tile]").count(), 21); assert.equal(await box.locator('[data-tile="ginga"]').innerText().then((t) => t.includes("？？？")), true);
    await box.locator('[data-tile="niji"]').click(); await shot("c3");
    await detail.locator("[data-play]").click(); const st = page.locator("[data-stage]"); await st.waitFor(); assert.equal(await page.locator('[data-evo="niji"]').count(), 1);
    await st.getByRole("button", { name: /スキップ/ }).click(); await st.getByText("思い出の再生").waitFor(); await st.click({ position: { x: 20, y: 20 } }); await st.waitFor({ state: "detached" });
    await tab("special"); await box.locator('[data-tile][data-got="1"]').first().click(); await shot("c4");
    await detail.getByRole("button", { name: /保有の会社/ }).click(); await page.getByLabel("閉じる", { exact: true }).waitFor(); // 銘柄の詳細へ
    assert.deepEqual(page.errors, []);
  }],
]);
