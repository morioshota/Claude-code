/* 画面のテスト: 📱 ホーム画面ウィジェットの設定(☁️同期の中) */
import assert from "node:assert/strict";
import { openApp, runAll, makeStock, overflowX } from "./ui-helper.mjs";

await runAll([
  ["鍵を作るとコードが出て、コピーでき、止められる", async () => {
    const page = await openApp({ stocks: [makeStock(0)], width: 320 });
    let createdAt = null;
    await page.route("**/api/sync**", (r) => {
      const u = r.request().url(), b = r.request().postDataJSON() || {};
      if (u.includes("a=status")) return r.fulfill({ json: { ready: true, registered: true, loggedIn: true, devices: [] } });
      if (u.includes("a=pull")) return r.fulfill({ json: { version: 0, doc: null, notes: {} } });
      if (u.includes("a=push")) return r.fulfill({ json: { version: 1, noteHashes: {} } });
      if (u.includes("a=widget-key")) { if (b.op === "issue") createdAt = "2026-12-24T00:00:00Z"; if (b.op === "revoke") createdAt = null; return r.fulfill({ json: { createdAt, ...(b.op === "issue" ? { key: "kdw_test" } : {}) } }); }
      return r.fulfill({ status: 404, json: {} });
    });
    await page.evaluate(() => { localStorage.setItem("kabu-sync-on", "1"); Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => { window.copied = t; } }, configurable: true }); });
    await page.reload(); await page.getByText("トレーナーLv").waitFor();
    await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => { window.copied = t; } }, configurable: true }));
    await page.getByRole("button", { name: /控え/ }).click();
    const box = page.locator("[data-widget-panel]");
    await box.getByRole("button", { name: "鍵を作る" }).click();
    await box.getByRole("button", { name: "コードをコピー" }).click();
    await box.getByText("コピーしました").waitFor();
    assert.match(await page.evaluate(() => window.copied), /kdw_test[\s\S]*Script\.complete/);
    assert.ok(await overflowX(page) <= 0);
    if (process.env.SHOT) await box.screenshot({ path: process.env.SHOT });
    await box.getByRole("button", { name: "鍵を止める" }).click();
    await box.getByRole("button", { name: "鍵を作る" }).waitFor();
    assert.equal(await box.getByLabel("ウィジェットのコード").count(), 0);
  }],
]);
