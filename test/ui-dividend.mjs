/* 画面のテスト: 💴 配当の記録と始めてからの損益 */
import assert from "node:assert/strict";
import { openApp, runAll, makeStock, stored, openCard, openTab, overflowX } from "./ui-helper.mjs";

const stocks = () => [makeStock(0, { name: "円の会社" }), makeStock(1, { name: "ドルの会社", code: "VOO", shares: 2 }), makeStock(2, { name: "見てるだけ", status: "watch", shares: "", avgPrice: "" })];
const pnlText = async (page) => {
  await openTab(page, "分析");
  await page.getByLabel("始めてからの損益をくわしく").click();
  const card = page.locator(".kzSecWrap", { hasText: "💰 始めてからの損益" }).first();
  await card.locator('[data-total-dividend="JPY"]').waitFor();
  return card;
};

await runAll([
  ["受取額を記録すると保存され、始めてからの損益に足される", async () => {
    const page = await openApp({ stocks: stocks() });
    await openCard(page, "円の会社");
    await page.getByRole("button", { name: "受け取った配当を記録" }).click();
    await page.getByLabel("受け取った日").fill("2026-06-20");
    await page.getByLabel("受取額").fill("1,234");
    await page.getByRole("button", { name: "記録する", exact: true }).click();
    await page.getByText("受け取った合計").waitFor();
    assert.ok(await overflowX(page) <= 0);
    await page.reload(); // 読み直しても残っている
    await page.getByText("トレーナーLv").waitFor();
    assert.deepEqual((await stored(page))[0].dividends.map((d) => [d.date, d.amount]), [["2026-06-20", 1234]]);
    assert.equal((await stored(page))[0].lastResearch, ""); // 鮮度は変わらない
    const card = await pnlText(page);
    assert.match(await card.locator('[data-total-dividend="JPY"]').innerText(), /1,234/);
    assert.match(await card.innerText(), /\+?6,234円/); // 含み損益5,000円＋配当
    await card.getByRole("button", { name: "年ごとの配当" }).click();
    assert.match(await card.innerText(), /2026年・日本株（1回）/);
    assert.deepEqual(page.errors, []);
  }],
  ["1株配当から税引き後を計算できる(特定口座/NISA)", async () => {
    const page = await openApp({ stocks: stocks() });
    await openCard(page, "円の会社");
    await page.getByRole("button", { name: "受け取った配当を記録" }).click();
    await page.getByRole("button", { name: "1株あたりの配当から計算" }).click();
    assert.equal(await page.getByLabel("対象の株数").inputValue(), "100");
    await page.getByLabel("1株の配当").fill("50");
    assert.equal(await page.getByLabel("受取額").inputValue(), "3985");
    await page.getByRole("button", { name: "NISA" }).click();
    assert.equal(await page.getByLabel("受取額").inputValue(), "5000");
  }],
  ["直す・消す・入力もれと未来の日付を断る", async () => {
    const s = stocks(); s[0].dividends = [{ id: "d1", date: "2026-06-20", amount: 1000 }];
    const page = await openApp({ stocks: s });
    await openCard(page, "円の会社");
    await page.getByTitle("この配当を直す").click();
    await page.getByLabel("受取額").fill("1500");
    await page.getByRole("button", { name: "直す", exact: true }).click();
    assert.deepEqual((await stored(page))[0].dividends, [{ id: "d1", date: "2026-06-20", amount: 1500 }]);
    await page.getByTitle("この配当を消す").click();
    await page.getByText("まだ記録がありません").waitFor();
    assert.equal((await stored(page))[0].dividends.length, 0);
    await page.getByRole("button", { name: "受け取った配当を記録" }).click();
    await page.getByRole("button", { name: "記録する", exact: true }).click();
    await page.getByText("受け取った日と受取額を入れてください").waitFor();
    await page.getByLabel("受取額").fill("10");
    await page.getByLabel("受け取った日").fill("2099-01-01");
    await page.getByRole("button", { name: "記録する", exact: true }).click();
    await page.getByText("未来になっています").waitFor();
  }],
  ["持ったことのないウォッチ銘柄には出ない", async () => {
    const page = await openApp({ stocks: stocks() });
    await openCard(page, "見てるだけ");
    await page.getByText("🔬 生態調査記録").first().waitFor();
    assert.equal(await page.getByText("💴 配当の記録").count(), 0);
  }],
]);
