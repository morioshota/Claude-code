/* 画面のテスト: 🌳積立(CSV・毎月の設定・金額の変更・リバランス)と総資産 */
import assert from "node:assert/strict";
import { openApp, runAll, makeStock, openTab, overflowX } from "./ui-helper.mjs";
const HEAD = `"約定日","受渡日","ファンド名","分配金","口座","取引","買付方法","数量［口］","単価","経費","為替レート","受付金額[現地通貨]","受渡金額/(ポイント利用)[円]","決済通貨"`;
const row = (d, n, k, h, u, p, a) => `"${d}","${d}","${n}","再投資型","NISA","${k}","${h}","${u}","${p}","0","-","-","${a}","円"`;
const SP = "ｅＭＡＸＩＳ　Ｓｌｉｍ　米国株式（Ｓ＆Ｐ５００）", VTI = "楽天・全米株式インデックス・ファンド(楽天・VTI)", rows = [HEAD];
for (let i = 0; i < 24; i++) { const y = 2024 + Math.floor((i + 11) / 12) - 0, d = new Date(Date.UTC(2025, i, 8)).toISOString().slice(0, 10).replace(/-/g, "/"); if (i < 12) rows.push(row(d, VTI, "買付", "積立", "10,000", "20,000", "20,000")); else rows.push(row(d, SP, "買付", "積立", "10,000", "30,000", "30,000")); void y; }
rows.push(row("2026/06/10", VTI, "解約", "-", "50,000", "28,000", "140,000"), row("2026/06/10", SP, "買付", "スポット", "50,000", "28,000", "140,000"));
const stored = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("kabu-funds-v1")));
const shot = async (page, n) => { assert.ok(await overflowX(page) <= 0, n); if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/${n}.png`, fullPage: true }); };

await runAll([
  ["CSVを読みこむ→確かめて取りこむ。リバランスでは入れたお金が増えない。金額の変更もできる", async () => {
    const page = await openApp({ stocks: [makeStock(0, { name: "個別の会社" })], width: process.env.SHOT ? 393 : 320 });
    await openTab(page, "分析"); await page.locator('[data-asset-tab="fund"]').click();
    await page.getByLabel("取引履歴のCSV").setInputFiles({ name: "t.csv", mimeType: "text/csv", buffer: Buffer.from(rows.join("\r\n")) });
    const pv = page.locator("[data-csv-preview]"); await pv.getByText("26件（新しく足すのは26件）").waitFor(); assert.match(await pv.innerText(), /毎月30,000円の設定を作ります/); await shot(page, "f1");
    await pv.getByRole("button", { name: "取りこむ" }).click(); await page.getByText("26件を取りこみました").waitFor();
    const inv = page.locator('[data-row="入れたお金"]'); assert.equal(await inv.count(), 0); await page.getByRole("button", { name: "▼ 始めてからの損益を見る" }).click(); assert.equal((await inv.innerText()).trim(), "600,000円"); await shot(page, "f2");
    assert.match(await page.locator('[data-row$="の増減"]').innerText(), /^\+240円（\+0\.03%）/); // 240÷(743,760−240)
    { const n = (t) => Number(t.replace(/[^\d.-]/g, "")), row = (l) => page.locator(`[data-row="${l}"]`).innerText(), [amt, pct] = (await row("含み損益（取得額比）")).split("（"), cost = n(await row("取得額")); // 楽天証券と同じ見方: 評価額−取得額。グラフの下(最新)とも同じ
      assert.equal(n(amt), 743760 - cost); assert.ok(Math.abs(n(pct) - (n(amt) / cost) * 100) < 0.06, `${amt} ${pct}`); assert.equal(n(await row("始めてからの損益")), 143760);
      const read = await page.locator("[data-chart-read]").innerText(); assert.ok(read.includes(`取得額比 ${pct.replace("）", "").trim()}`) && read.includes(amt.trim()), read); }
    // リバランス
    await page.getByRole("button", { name: "🔁 リバランス" }).click(); const sel = page.getByLabel("持っているファンドから");
    await sel.first().selectOption("r100033"); await sel.first().selectOption("m253266"); await page.getByLabel("リバランスの金額").fill("50,000"); await page.getByRole("button", { name: "記録する", exact: true }).click(); await page.getByText("リバランスを記録しました").waitFor();
    assert.equal((await inv.innerText()).trim(), "600,000円"); assert.equal((await stored(page)).tx.filter((t) => t.how === "rebalance").length, 2);
    // 積立額の変更
    await page.getByRole("button", { name: "変える", exact: true }).click(); await page.getByLabel("新しい金額").fill("45000"); await page.getByLabel("約定する日").fill("7"); await page.getByRole("button", { name: "変える", exact: true }).last().click(); await page.getByText("毎月の設定を変えました").waitFor();
    assert.deepEqual((await stored(page)).plans.map((p) => [p.amount, p.day, !!p.to]).sort(), [[30000, 8, true], [45000, 7, false]]);
    // グラフをなぞると、ファンドの一覧もその日の数字になる。最新に戻せる
    const list = page.locator("[data-fund-list]"), now = await list.innerText(), svg = page.locator("svg").filter({ has: page.locator("circle") }).first(); await svg.scrollIntoViewIfNeeded(); const bx = await svg.boundingBox();
    await page.mouse.click(bx.x + bx.width * 0.3, bx.y + 60); await page.locator("[data-day-bar]").getByText("の状態").waitFor(); const then = await list.innerText(); assert.notEqual(then, now); assert.match(then, /この月の積立/); assert.doesNotMatch(then, /米国株式\(S&P500\)/); await shot(page, "f4");
    await page.locator("[data-day-bar]").getByRole("button", { name: "最新に戻す" }).click(); assert.equal(await list.innerText(), now);
    // 大樹・記録のたたみ方
    await page.locator("[data-tree-glow]").waitFor({ state: "attached" }); await page.getByText("✨ 評価額の最高を更新中").waitFor(); await page.getByLabel("大樹に話しかける").click(); await page.getByRole("button", { name: /大樹の成長記録/ }).click(); await page.getByText("枝に小鳥が巣をつくった").waitFor(); assert.ok(await overflowX(page) <= 0);
    await page.getByRole("button", { name: /すべて見る/ }).click(); assert.equal(await page.locator("[data-tx-year]").count(), new Set(["2025", "2026", await page.evaluate(() => String(new Date().getFullYear()))]).size); await page.locator('[data-tx-year="2025"]').click(); await page.locator('[data-tx-year="2025"]').scrollIntoViewIfNeeded(); await page.locator("[data-tx-fold]").click(); assert.equal(await page.locator("[data-tx]").count(), 5);
    // 全体と図鑑の上
    await page.locator('[data-asset-tab="all"]').click(); await page.locator("[data-total-view]").getByText("■ 🌳 積立").waitFor(); await page.locator("[data-chart-read]").waitFor(); await page.getByText("🇺🇸 米国株", { exact: true }).waitFor(); await shot(page, "f3");
    await openTab(page, "図鑑"); assert.match(await page.locator("[data-fold]").innerText(), /🌳 積立/); assert.ok(await overflowX(page) <= 0); await page.getByLabel("保有資産をくわしく").click(); await page.locator('[data-asset-block="fund"]').waitFor(); assert.deepEqual(await page.locator("[data-asset-block]").evaluateAll((l) => l.map((e) => e.dataset.assetBlock)), ["JPY", "fund"]); assert.ok(await overflowX(page) <= 0); await page.getByRole("button", { name: "▲ たたむ", exact: true }).click();
    // 今日タブ: ファンドも1本ずつ出る。押すと積立の画面へ
    await openTab(page, "今日"); assert.equal(await page.locator("[data-day-funds] [data-day-row]").count(), 2); await page.getByRole("button", { name: "▼ くわしく見る" }).click(); assert.match(await page.locator('[data-day-total="fund"]').innerText(), /🌳 積立[\s\S]*2本/); assert.match(await page.locator("[data-day-funds]").innerText(), /口・[\d,]+円 → [\d,]+円/); assert.ok(await overflowX(page) <= 0); await page.locator("[data-day-funds] [data-day-row]").first().click(); await page.locator("[data-funds]").waitFor(); await openTab(page, "図鑑");
    assert.match(await page.locator("[data-total-line]").innerText(), /総資産[\s\S]*円/); await page.reload(); await page.locator("[data-total-line]").waitFor();
    // 牧場: 大樹は1回目でひとこと、続けてもう一度で積立の画面へ
    await openTab(page, "牧場"); const cv = page.locator("canvas").first(); await page.waitForTimeout(900); await cv.scrollIntoViewIfNeeded(); const tap = async () => { const b = await cv.boundingBox(), t = await cv.evaluate((e) => { const h = e._hitRects.find((x) => x.id === "__fundtree"); return { x: h.x + h.w / 2, y: h.y + h.h * 0.78 }; }); await page.mouse.click(b.x + t.x, b.y + t.y); };
    await tap(); assert.equal(await cv.getAttribute("data-poke"), "__fundtree"); await page.waitForTimeout(120); if (process.env.SHOT) await cv.screenshot({ path: `${process.env.SHOT}/talk.png` }); await tap(); await page.locator("[data-funds]").waitFor();
    assert.deepEqual(page.errors, []);
  }],
  ["CSVが無くても、今の口数から始められる。違うCSVは断る", async () => {
    const page = await openApp({ stocks: [makeStock(0)], width: 320 });
    await openTab(page, "分析"); await page.locator('[data-asset-tab="fund"]').click();
    await page.getByLabel("取引履歴のCSV").setInputFiles({ name: "x.csv", mimeType: "text/csv", buffer: Buffer.from("a,b\n1,2") }); await page.getByText(/見出しが見つかりません/).waitFor();
    await page.getByRole("button", { name: "今の口数から始める" }).click(); await page.getByLabel("ファンドを探す").fill("オルカン"); await page.getByRole("button", { name: "探す", exact: true }).click(); await page.getByRole("button", { name: "eMAXIS Slim 全世界株式(オール・カントリー)", exact: true }).click();
    await page.getByLabel("いまの口数", { exact: true }).fill("168,100"); await page.getByLabel("平均取得価額", { exact: true }).fill("28556"); await page.getByRole("button", { name: "記録する", exact: true }).click(); await page.getByText("記録しました").waitFor();
    await page.getByRole("button", { name: "▼ 始めてからの損益を見る" }).click(); assert.equal((await page.locator('[data-row="入れたお金"]').innerText()).trim(), "480,026円"); assert.ok(await overflowX(page) <= 0); assert.deepEqual(page.errors, []);
  }],
]);
