/* 画面のテスト: 📚 調査記録の横断検索 */
import assert from "node:assert/strict";
import { openApp, runAll, makeStock, stored, overflowX } from "./ui-helper.mjs";

const filler = Array.from({ length: 60 }, (_, i) => `段落${i + 1}: 事業の説明が続く。`).join("\n");
const stocks = [
  makeStock(0, { name: "建設会社", noteCount: 2, lastResearch: "2026-06-01", triggers: ["受注残が2四半期連続で減少"] }),
  makeStock(1, { name: "機械会社", status: "watch", logs: [{ date: "2026-08-01", text: "受注残の開示は11月" }, { date: "2026-08-02", text: "別のメモ" }] }),
  makeStock(2, { name: "無関係" }),
];
const notes = { t0: [
  { id: "n1", date: "2026-02-01", title: "初回リサーチ", body: `# 概要\n${filler}\n| 項目 | 値 |\n|---|---|\n| 受注残 | **1,200億円** |\n${filler}`, diff: "", ai: false },
  { id: "n2", date: "2026-06-01", title: "円安の影響", body: "為替の話", diff: "", ai: false },
] };

const start = async (width) => {
  const page = await openApp({ stocks, notes, width });
  await page.getByRole("button", { name: "記録をさがす" }).click();
  await page.getByLabel("さがす言葉").fill("受注残");
  await page.locator("[data-find-stock]").first().waitFor();
  return page;
};
const visible = (page, sel) => page.locator(sel).evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });

await runAll([
  ["言葉で全銘柄から見つかり、種類で絞れる", async () => {
    const page = await start();
    assert.equal(await page.locator("[data-find-stock]").count(), 2);
    assert.equal(await page.locator("[data-find-entry]").count(), 3);
    await page.getByRole("button", { name: "調査記録 1" }).click();
    assert.equal(await page.locator("[data-find-entry]").count(), 1);
    await page.getByLabel("さがす言葉").fill("存在しない言葉");
    await page.getByText("を含む記録はありません").waitFor();
    assert.deepEqual(page.errors, []);
  }],
  ["結果をタップすると記録が開いて当たった所が見え、閉じると結果に戻る", async () => {
    const page = await start();
    await page.locator('[data-find-entry="note"]').click();
    await page.locator(".kzFindHit").waitFor();
    assert.match(await page.locator(".kzFindHit").innerText(), /受注残/);
    assert.ok(await visible(page, ".kzFindHit"), "当たった所が画面の外");
    assert.equal(await page.locator("td b", { hasText: "1,200億円" }).count(), 1); // 表の中の太字
    await page.getByLabel("閉じる").click();
    assert.equal(await page.getByLabel("さがす言葉").inputValue(), "受注残");
    assert.equal(await page.locator("[data-find-entry]").count(), 3);
  }],
  ["クイックメモ・仮説の結果も、その場所が見える", async () => {
    const page = await start();
    for (const kind of ["log", "base"]) {
      await page.locator(`[data-find-entry="${kind}"]`).click();
      await page.locator(".kzFindHit").waitFor();
      assert.match(await page.locator(".kzFindHit").innerText(), /受注残/);
      assert.ok(await visible(page, ".kzFindHit"), kind);
      await page.getByLabel("閉じる").click();
    }
  }],
  ["探して開いただけでは、鮮度・Lvは変わらない", async () => {
    const page = await start();
    const pick = (l) => l.map((s) => [s.id, s.lastResearch, s.noteCount, s.logs.length]);
    const before = pick(await stored(page));
    await page.locator('[data-find-entry="note"]').click();
    await page.locator(".kzFindHit").waitFor();
    assert.deepEqual(pick(await stored(page)), before);
  }],
  ["小さい画面(幅320)でも横にはみ出さない", async () => {
    const page = await start(320);
    assert.ok(await overflowX(page) <= 0);
    await page.getByLabel("閉じる").click();
    assert.ok(await overflowX(page) <= 0);
  }],
]);
