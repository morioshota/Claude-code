/* 画面のテスト: 分析タブ(銘柄ごとの一覧・グラフの見方・説明の「？」)とパーティ分析 */
import assert from "node:assert/strict";
import { openApp, openTab, runAll, makeStock, overflowX } from "./ui-helper.mjs";
const stocks = [
  makeStock(0, { name: "大きい会社", shares: 1000, avgPrice: 900, type: "build" }), makeStock(1, { name: "小さい会社", shares: 100, avgPrice: 1200, type: "life", buyDate: "2026-06-01" }),
  makeStock(2, { name: "売った会社", type: "tech", status: "sold", buyDate: "2026-03-01", soldAt: "2026-09-01", sellPrice: 1300, avgPrice: 1000 }), makeStock(3, { name: "ドルの会社", code: "VOO", type: "basket", shares: 2, avgPrice: 900 }),
];
const yen = (t) => Number(t.replace(/[^\d.-]/g, ""));
const open = async (w) => { const page = await openApp({ stocks, width: w }); await openTab(page, "分析"); await page.locator("[data-asset-row]").first().waitFor(); return page; };

await runAll([
  ["銘柄ごとの「この期間の損益」を足すと、損益の合計と同じになる", async () => {
    const page = await open();
    const rows = await page.locator("[data-asset-row] b").allInnerTexts();
    assert.equal(rows.length, 3); // 売った会社も出る
    assert.ok(await page.getByText("この期間に売却").count());
    const total = yen(await page.getByText("（上の「損益の合計」と同じ）").locator("b").innerText());
    assert.ok(Math.abs(rows.map(yen).reduce((a, b) => a + b, 0) - total) <= rows.length, `${rows} / ${total}`);
  }],
  ["一覧を 含み損益・構成比・タイプ別 に切り替えられる", async () => {
    const page = await open();
    await page.getByRole("button", { name: "構成比" }).click();
    const pct = (await page.locator("[data-asset-row] b").allInnerTexts()).map(yen);
    assert.ok(Math.abs(pct.reduce((a, b) => a + b, 0) - 100) < 0.3);
    await page.getByRole("button", { name: "タイプ別" }).click();
    await page.locator("[data-asset-row]", { hasText: "ビルド" }).waitFor();
    await page.getByRole("button", { name: "含み損益" }).last().click();
    assert.equal(await page.locator("[data-asset-row]").count(), 2);
    assert.deepEqual(page.errors, []);
  }],
  ["グラフの4つの見方が描け、覚えている。幅320でもはみ出さない", async () => {
    const page = await open(320);
    for (const m of ["この期間の損益", "含み損益", "積み上げ", "時価と取得額"]) { await page.getByRole("button", { name: m }).first().click(); await page.waitForTimeout(80); assert.ok(await overflowX(page) <= 0, m); }
    await page.getByRole("button", { name: "この期間の損益" }).first().click();
    assert.equal(await page.evaluate(() => localStorage.getItem("kabu-asset-mode")), "total");
    assert.deepEqual(page.errors, []);
  }],
  ["説明は「？」で開く。推奨ではない旨は開かなくても見える", async () => {
    const page = await open();
    await page.getByText("良し悪しの判定や売買の推奨ではありません").first().waitFor();
    assert.equal(await page.getByText("その日の終値に掛けて再現").count(), 0);
    await page.getByRole("button", { name: "計算のしかた" }).last().click();
    await page.getByText("その日の終値に掛けて再現").waitFor();
  }],
  ["パーティ分析は金額の割合で出る", async () => {
    const page = await openApp({ stocks });
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: "📊 パーティ" }).click();
    await page.locator('[data-party="build"]').waitFor();
    // 1000株×1050円=105万 / 小さい会社 10.5万 / ドル 2株×$1050×150円=31.5万
    await page.getByText("合計 1,470,000円・円換算").waitFor();
    assert.match(await page.locator('[data-party="build"]').innerText(), /71\.4%/);
    assert.equal(await page.getByText("偏りは大きくありません").count(), 0);
  }],
]);
