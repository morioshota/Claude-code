/* 画面のテスト: ふだんの操作(詳細の開け閉め・登録・メモ・売買の記録・ボタンの重なり) */
import assert from "node:assert/strict";
import { openApp, runAll, makeStock, stored, openCard, openTab, overlaps, overflowX } from "./ui-helper.mjs";

const stocks = [makeStock(0, { name: "とても長い名前のテスト株式会社ホールディングス" }), makeStock(1), makeStock(2, { status: "sold", soldAt: "2026-06-01", sellPrice: 1200 })];

await runAll([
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
    await page.getByRole("button", { name: "あたらしくゲット" }).click();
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
  ["クイックメモを書くと保存され、Lvが上がる", async () => {
    const page = await openApp({ stocks });
    await openCard(page, "テスト2");
    await page.getByPlaceholder("例: 決算発表は8/8").fill("テストのメモ");
    await page.getByRole("button", { name: "＋記録" }).click();
    await page.getByText("研究度（調査記録0件×3 ＋ メモ1件）").waitFor();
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
