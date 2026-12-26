/* 画面のテスト: 絵まわり(タイプの背景・卒業写真・上に出す警告)。見た目の良し悪しではなく「出ているか・動きすぎないか」 */
import assert from "node:assert/strict";
import { EVO_FX } from "../src/data/evolution.js";
import { stored, openApp, openTab, openCard, runAll, makeStock } from "./ui-helper.mjs";
const types = ["cosmo", "metal", "spark", "build", "play", "drive", "life", "tech", "money", "market", "basket"];

await runAll([
  ["11タイプすべてに、ちがう背景が出る。背景は動かない", async () => {
    const page = await openApp({ stocks: types.map((type, i) => makeStock(i, { type, noteCount: 9, lastResearch: "2026-12-20" })) });
    const bg = await page.locator(".kzCardRoot .kzScene").evaluateAll((l) => l.map((e) => getComputedStyle(e).backgroundImage.split("url(")[1]));
    assert.equal(bg.length, 11); assert.equal(new Set(bg).size, 11);
    assert.equal(await page.evaluate(() => document.getAnimations().filter((a) => a.effect.target && a.effect.target.closest(".kzScene")).length), 0);
    await openCard(page, "テスト4");
    assert.equal(await page.locator("[data-overlay] .kzScene").count(), 1);
    await page.getByTitle("カードを裏返す").click();
    assert.equal(await page.locator("[data-overlay] .kzScene").count(), 0);
    assert.deepEqual(page.errors, []);
  }],
  ["図鑑カードは、どの種族・段階・名前でも同じ大きさ", async () => {
    for (const width of [320, 393]) {
      const page = await openApp({ width, stocks: Array.from({ length: 44 }, (_, i) => makeStock(i, { type: types[i % 11], noteCount: [0, 1, 3, 5, 9][i % 5], evoPattern: ["hat", "wings", "halo", "scarf", "wand", "horns"][i % 6], shiny: i % 7 === 0, status: i % 9 === 0 ? "sold" : i % 8 === 0 ? "watch" : "hold", name: i % 4 ? `会社${i}` : "とても長い名前の会社ホールディングス" })) });
      const h = await page.locator(".kzCardRoot").evaluateAll((l) => l.map((e) => Math.round(e.getBoundingClientRect().height)));
      assert.equal(h.length, 44); assert.ok(Math.max(...h) - Math.min(...h) <= 1, `${width}: ${Math.min(...h)}〜${Math.max(...h)}`);
      assert.deepEqual(page.errors, []); await page.close();
    }
  }],
  ["卒業写真ができ、タップで詳細が開く", async () => {
    const page = await openApp({ stocks: types.map((type, i) => makeStock(i, { type, status: "sold", soldAt: "2026-06-01", sellPrice: 1200, noteCount: i })) });
    await openTab(page, "アルバム");
    await page.locator('[data-photo="ready"]').first().waitFor();
    await page.getByRole("button", { name: /卒業写真/ }).first().click();
    await page.locator("[data-overlay]").waitFor();
    assert.deepEqual(page.errors, []);
  }],
  ["卒業写真の家は、リリースしたときの状態で写る", async () => {
    const sold = (i, sellPrice, x = {}) => makeStock(i, { type: "build", name: `家${i}`, status: "sold", soldAt: "2026-06-01", avgPrice: 1000, sellPrice, noteCount: 4, ...x });
    const page = await openApp({ stocks: [sold(0, 1500), sold(1, 950), sold(2, 900), sold(3, "")] });
    await openTab(page, "アルバム");
    for (const [i, h] of [[0, "normal"], [1, "shabby"], [2, "burning"], [3, "normal"]]) { const ph = page.locator("[data-photo]", { has: page.getByAltText(`家${i}の卒業写真`) }); await page.getByText(new RegExp(`^家${i}`)).first().scrollIntoViewIfNeeded(); await ph.waitFor(); assert.equal(await ph.getAttribute("data-house"), h); }
    await page.getByText("（+50.0%）").first().waitFor(); await page.getByText("にげるライン超え").first().waitFor();
    assert.deepEqual(page.errors, []);
  }],
  ["進化の場面: 21種類とも最後まで流れ、スキップもできる", async () => {
    const page = await openApp({ stocks: [makeStock(0, { name: "育つ会社", noteCount: 9, evoFxBest: "ultra", evoFxLog: Object.keys(EVO_FX).map((kind, i) => ({ stage: 5, star: i + 1, kind, date: "2026-12-01" })) })] });
    await openCard(page, "育つ会社"); await page.getByTitle("カードを裏返す").click();
    for (const [i, kind] of Object.keys(EVO_FX).entries()) {
      await page.locator(`[data-star-fx="${i + 1}"]`).click();
      const st = page.locator("[data-stage]"); await st.locator(`[data-evo="${kind}"]`).waitFor();
      await st.getByRole("button", { name: /スキップ/ }).click(); await st.getByText("タップでとじる").waitFor();
      const px = await st.locator("canvas").evaluate((c) => { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
      assert.ok(px > 500, kind);
      await st.click({ position: { x: 20, y: 20 } }); assert.equal(await st.count(), 0); assert.deepEqual(page.errors, [], kind);
    }
  }],
  ["記録の無い昔の進化は、残っている なごり の演出で再生する", async () => {
    const page = await openApp({ stocks: [makeStock(0, { name: "昔から居る会社", noteCount: 9, evoFxBest: "ultra", evoFx: "niji", evoFxLog: [{ stage: 5, kind: "sakura", date: "2026-12-01" }] })] });
    await openCard(page, "昔から居る会社"); await page.getByTitle("カードを裏返す").click();
    assert.deepEqual(await page.locator("[data-fx]").evaluateAll((l) => l.map((e) => e.dataset.fx)), ["niji", "niji", "niji", "sakura"]);
    await page.getByText("2026年11月14日より前の進化").waitFor();
    await page.locator('[data-grow="3"]').click(); await page.locator('[data-stage] [data-evo="niji"]').waitFor();
    assert.deepEqual(page.errors, []);
  }],
  ["🚨にげるライン・👀ねらいめラインは、お知らせを開かなくても上に出る", async () => {
    const page = await openApp({ stocks: [makeStock(0, { name: "超過の会社", avgPrice: 2000 }), makeStock(1, { name: "指値の会社", status: "watch", shares: "", avgPrice: "", plan: { step: "designed", entries: [{ label: "打診", price: 1060 }] } })] });
    await page.getByText("にげるラインを超えた銘柄が1件").waitFor();
    await page.getByText("ねらいめラインに近い・到達した銘柄").waitFor();
    assert.equal(await page.locator("[data-alert-line]").count(), 0);
    // ほかのタブでは1行。押すと開き、タブを替えるとまた1行
    for (const t of ["今日", "分析"]) {
      await openTab(page, t);
      const line = page.locator("[data-alert-line]");
      assert.match(await line.innerText(), /超過 1件[\s\S]*ねらいめ 1件/);
      assert.ok((await line.boundingBox()).height < 40);
      assert.equal(await page.getByText("にげるラインを超えた銘柄が1件").count(), 0);
      await line.click();
      await page.getByText("にげるラインを超えた銘柄が1件").waitFor();
      await page.getByText("売買の推奨ではありません", { exact: false }).first().waitFor();
    }
    assert.deepEqual(page.errors, []);
  }],
  ["進化は画面いっぱいの場面で、まえ・いまが並ぶ。タップで閉じ、うら面からもう一度見られる", async () => {
    const page = await openApp({ stocks: [makeStock(0, { name: "育つ会社", logs: [1, 2].map((i) => ({ date: `2026-12-0${i}`, text: `m${i}` })) }), makeStock(1, { name: "伝説の会社", noteCount: 11, logs: [{ date: "2026-12-01", text: "a" }] })] });
    const memo = async () => { const inp = page.locator("[data-overlay] input").last(); await inp.fill("月次を確認"); await inp.press("Enter"); };
    await openCard(page, "育つ会社"); await memo();
    const st = page.locator("[data-stage]"); await st.waitFor();
    const b = await st.boundingBox(); assert.ok(b.width >= 393 && b.height >= 852);
    await st.locator("[data-before-after]").waitFor();
    await page.waitForTimeout(400); await st.click(); assert.equal(await st.count(), 0);
    const evo = (await stored(page))[0].evoPattern; assert.ok(evo);
    await page.getByTitle("カードを裏返す").click();
    assert.equal(await page.locator("[data-grow]:not([disabled])").count(), 1); // ST2だけ押せる
    await page.locator('[data-grow="2"]').click(); await st.getByText("思い出の再生").waitFor(); await st.click();
    assert.equal((await stored(page))[0].evoPattern, evo);
    await page.getByLabel("閉じる").click();
    // デンセツの★: Lv.35 → 36 で★1
    await openCard(page, "伝説の会社"); await memo();
    await st.getByText("★1").first().waitFor(); await st.click();
    await page.getByLabel("閉じる").click();
    assert.match(await page.locator("[data-stars]").innerText(), /★1/);
    const lg = (await stored(page))[1].evoFxLog; assert.equal(lg.length, 1); assert.deepEqual([lg[0].stage, lg[0].star], [5, 1]);
    await openCard(page, "伝説の会社"); await page.getByTitle("カードを裏返す").click(); await page.locator('[data-star-fx="1"]').click();
    await st.locator(`[data-evo="${lg[0].kind}"]`).waitFor();
    assert.deepEqual(page.errors, []);
  }],
]);
