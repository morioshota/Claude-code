/* 画面のテスト: ⚖️信用取引(切り替え・建玉・返済)と🏦借入 */
import assert from "node:assert/strict";
import { openApp, runAll, makeStock, stored, openCard, openTab, overflowX } from "./ui-helper.mjs";
const shot = async (page, n) => { assert.ok(await overflowX(page) <= 0, `はみ出し ${n}`); };
const plus = (n) => new Date(Date.now() + n * 864e5 + 9 * 36e5).toISOString().slice(0, 10); // 日本の日付
const num = (t) => Number(t.replace(/[^\d.-]/g, ""));
const fund = { tx: [], plans: [{ id: "p", fund: "m253266", amount: 30000, day: 8, from: "2025-01", to: "" }], names: { m253266: "S&P500" }, csvUntil: "2024-12-31" };

await runAll([
  ["現物→信用に切り替えると、総資産は株を買った金額のぶん減り、含み損益は同じ", async () => {
    const page = await openApp({ stocks: [makeStock(0, { name: "信用の会社", shares: 1000 }), makeStock(1, { name: "現物の会社" })], width: 320 });
    await page.evaluate((f) => localStorage.setItem("kabu-funds-v1", JSON.stringify(f)), fund); await page.reload();
    const total = async () => { await openTab(page, "分析"); await page.locator('[data-asset-tab="all"]').click(); const v = page.locator("[data-total-view]"); await v.getByText("🇯🇵").first().waitFor({ timeout: 100 }).catch(() => {}); await page.waitForTimeout(600); const t = await v.innerText(); return [num(t.split("\n")[1]), await v.locator('[data-row="含み損益（取得額比）"]').innerText()]; };
    const before = await total(); await openTab(page, "図鑑"); await openCard(page, "信用の会社");
    await page.getByLabel("信用取引を記録する").click(); await page.getByRole("button", { name: "いまの保有を信用に切り替える" }).click(); await page.locator("[data-lot]").waitFor(); await shot(page, "切り替え");
    const s = (await stored(page))[0]; assert.equal(s.shares, undefined); assert.deepEqual(s.margin.map((l) => [l.shares, l.price, l.date]), [[1000, 1000, "2026-01-05"]]); assert.equal(s.lastResearch, "");
    await page.getByText("⚖️ 信用の建玉").first().waitFor();
    // 返済期限が近いとお知らせに出る
    await page.getByRole("button", { name: "直す", exact: true }).first().click(); await page.getByLabel("返済期限（空欄=無期限）").fill(plus(12)); await page.getByLabel("金利（年%・任意）").fill("2.8"); await page.locator("[data-margin-form]").getByRole("button", { name: "直す", exact: true }).click(); await page.locator("[data-lot]").getByText("あと12日").waitFor(); await shot(page, "期限");
    await page.getByLabel("閉じる").first().click().catch(() => page.keyboard.press("Escape"));
    const after = await total(); assert.equal(before[0] - after[0], 1000000); assert.equal(after[1], before[1]); await shot(page, "全体");
    await page.locator('[data-asset-tab="stock"]').click(); const rows = page.locator("[data-margin-rows]").first(); assert.match(await rows.innerText(), /\+50,000円[\s\S]*1,000,000円/); await page.waitForTimeout(500); await shot(page, "個別株");
    await openTab(page, "今日"); await page.getByText("⚖️ 信用の建玉 1,000,000円").waitFor(); await shot(page, "今日");
    await openTab(page, "図鑑"); await page.getByRole("button", { name: /お知らせ/ }).click(); assert.match(await page.locator("[data-margin-due]").innerText(), /あと12日[\s\S]*信用の会社 1,000株/); await shot(page, "お知らせ");
    await openTab(page, "牧場"); await page.waitForTimeout(500); assert.deepEqual(page.errors, []);
  }],
  ["一部を返済して確定する。残っているうちはリリースできない。取り消せる", async () => {
    const page = await openApp({ stocks: [makeStock(0, { name: "信用の会社", shares: "", avgPrice: "", margin: [{ id: "m", date: "2026-09-01", side: "long", shares: 500, price: 1000, due: "", rate: 2.8 }] })], width: 320 });
    await openCard(page, "信用の会社"); await page.getByRole("button", { name: "返済した", exact: true }).click();
    await page.getByLabel("返済した株数").fill("600"); await page.getByRole("button", { name: "記録する", exact: true }).click(); await page.getByText("この建玉は500株です").waitFor();
    await page.getByLabel("返済した株数").fill("200"); await page.getByLabel("売った値段（1株・円）").fill("1,100"); await page.getByLabel("金利・手数料など（引かれた合計・円）").fill("1500"); await page.getByRole("button", { name: "記録する", exact: true }).click();
    assert.match(await page.locator("[data-lot-done]").innerText(), /\+18,500円/); assert.match(await page.locator("[data-lot]").innerText(), /300株/); await shot(page, "返済");
    let said = ""; page.on("dialog", (d) => { said = d.message(); }); await page.getByRole("button", { name: /リリース（売却済みへ）/ }).click(); assert.match(said, /建玉が残っています/); assert.equal((await stored(page))[0].status, "hold");
    await page.getByRole("button", { name: "取り消す" }).click(); assert.match(await page.locator("[data-lot]").innerText(), /500株/); assert.deepEqual(page.errors, []);
  }],
  ["借入: 登録・追加で借りる・一括返済・直す。総資産などには出ない", async () => {
    const page = await openApp({ stocks: [makeStock(0)], width: 320 });
    await page.evaluate((f) => localStorage.setItem("kabu-funds-v1", JSON.stringify(f)), fund); await page.reload(); await page.locator("[data-total-line]").waitFor(); await page.waitForTimeout(500);
    const top = await page.locator("[data-total-line]").innerText(); await openTab(page, "分析"); await page.locator('[data-asset-tab="loan"]').click();
    await page.getByRole("button", { name: "登録する", exact: true }).click(); await page.getByText("を入れてください").waitFor();
    const f = (l, v) => page.getByLabel(l, { exact: true }).fill(v); await f("名前", "カードローンA"); await f("いまの残高（円）", "300,000"); await f("残高を見た日", plus(-70)); await f("金利（年%）", "14.6"); await f("毎月の返済額（円）", "10000"); await f("毎月の返済日（1〜31。31は月末）", "27"); await page.getByRole("button", { name: "登録する", exact: true }).click();
    const card = page.locator('[data-loan="カードローンA"]'); await card.waitFor(); assert.match(await card.innerText(), /返し終わる予定[\s\S]*\d{4}年\d+月（あと\d+回）/); await page.getByLabel("借入の残高の見通し").waitFor(); assert.equal(await page.locator('[data-loan-top] [data-row="これから払う利息"]').innerText(), await card.locator('[data-row="これから払う利息"]').innerText());
    { const v = page.locator("[data-loan-outlook]"), read = page.locator("[data-loan-outlook-read]"), was = await read.innerText(), svg = v.locator("svg"); await svg.scrollIntoViewIfNeeded(); const y0 = (await page.locator("[data-loan-pays]").boundingBox()).y, b = await svg.boundingBox(); await page.mouse.click(b.x + b.width * 0.8, b.y + 60); assert.match(await v.innerText(), /の予定/); assert.match(await read.innerText(), /今日からここまでの利息\s+[\d,]+円[\s\S]*今日との差 -/); assert.equal((await page.locator("[data-loan-pays]").boundingBox()).y, y0); await v.getByRole("button", { name: "今日に戻す" }).click(); assert.equal(await read.innerText(), was);
      const pays = page.locator("[data-loan-pays]"); await pays.getByRole("button", { name: "年ごと" }).click(); assert.match(await pays.innerText(), /今年/);
      const tr = page.locator("[data-loan-try]"); await tr.getByRole("button", { name: "今日1回" }).click(); await tr.getByLabel("多く返す金額（円）").fill("50,000"); assert.ok(num(await tr.locator('[data-row="利息の差"]').innerText()) > 0); } await shot(page, "借入");
    const row = (l) => card.locator(`[data-row="${l}"]`).innerText(); assert.ok(num(await row("払った利息（記録してから）")) > 0); assert.equal(await row("払った利息（記録してから）"), await page.locator('[data-loan-top] [data-row="払った利息（記録してから）"]').innerText()); // 1件なら合計と同じ
    await card.getByRole("button", { name: "▼ 返済・追加・変更を記録する" }).click(); await card.getByRole("button", { name: "追加で借りた" }).click(); await page.getByLabel("追加で借りた金額（円）").fill("100000"); await page.getByLabel(/新しい毎月の返済額/).fill("15000"); await shot(page, "追加"); await card.getByRole("button", { name: "記録する", exact: true }).click(); assert.match(await row("毎月の返済"), /15,000円/);
    const st = await page.evaluate(() => JSON.parse(localStorage.getItem("kabu-loans-v1"))); assert.deepEqual(st.loans[0].events.map((e) => [e.kind, e.amount, e.pay]), [["borrow", 100000, 15000]]);
    await card.getByRole("button", { name: "一括返済" }).click(); await card.getByRole("button", { name: "記録する", exact: true }).click(); await card.getByText("返し終わり", { exact: true }).waitFor(); await card.getByLabel("この記録を消す").first().click(); assert.match(await row("毎月の返済"), /15,000円/); await shot(page, "記録");
    // ほかの画面には出ない・数字も変わらない
    for (const t of ["図鑑", "今日", "アルバム"]) { await openTab(page, t); await page.waitForTimeout(300); assert.ok(!(await page.locator("body").innerText()).includes("カードローンA"), t); } await openTab(page, "図鑑"); assert.equal(await page.locator("[data-total-line]").innerText(), top);
    await page.reload(); await openTab(page, "分析"); await page.locator('[data-asset-tab="loan"]').click(); await card.waitFor(); assert.deepEqual(page.errors, []);
  }],
]);
