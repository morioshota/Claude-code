/* 画面のテスト: 分析タブ(銘柄ごとの一覧・グラフの見方・説明の「？」)とパーティ分析 */
import assert from "node:assert/strict";
import { openApp, openTab, openCard, runAll, makeStock, overflowX } from "./ui-helper.mjs";
const stocks = [
  makeStock(0, { name: "大きい会社", shares: 1000, avgPrice: 900, type: "build" }), makeStock(1, { name: "小さい会社", shares: 100, avgPrice: 1200, type: "life", buyDate: "2026-06-01" }),
  makeStock(2, { name: "売った会社", type: "tech", status: "sold", buyDate: "2026-03-01", soldAt: "2026-09-01", sellPrice: 1300, avgPrice: 1000 }), makeStock(3, { name: "ドルの会社", code: "VOO", type: "basket", shares: 2, avgPrice: 900 }),
];
const yen = (t) => Number(t.replace(/[^\d.-]/g, ""));
const open = async (w) => { const page = await openApp({ stocks, width: w }); await openTab(page, "分析"); await page.locator("[data-asset-row]").first().waitFor(); return page; };

await runAll([
  ["今日の損益に、円とドルの合計(円換算)が出る。分析の保有資産の合計とも同じ・幅320でもはみ出さない", async () => {
    const page = await open(320);
    await page.locator("[data-stock-top]").getByLabel("保有資産をくわしく").click(); await page.locator("[data-stock-top]").getByText("🇺🇸 米国株").first().waitFor();
    const a = await page.locator("[data-comb-day]").innerText();
    assert.match(a, /\+28,000円/); // 円 (1000+100)株×20円=22,000 ＋ ドル 2株×$20×150円=6,000
    assert.match(a, /日本 12\/24・米国 12\/24/);
    assert.ok(await overflowX(page) <= 0);
    await openTab(page, "今日");
    await page.getByRole("button", { name: "▼ くわしく見る" }).click();
    assert.match(await page.locator('[data-day-total="comb"]').innerText(), /\+28,000円/);
    assert.ok(await overflowX(page) <= 0);
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
    assert.deepEqual(page.errors, []);
  }],
  ["銘柄ごとの「この期間の損益」を足すと、損益の合計と同じになる", async () => {
    const page = await open();
    const rows = await page.locator("[data-asset-row] b").allInnerTexts();
    assert.equal(rows.length, 3); // 売った会社も出る
    assert.ok(await page.getByText("この期間に売却").count());
    const total = yen(await page.getByText("（上の「この期間の損益」と同じ）").locator("b").innerText());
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
    for (const m of ["この期間の損益", "含み損益", "積み上げ", "評価額と取得額"]) { await page.getByRole("button", { name: m }).first().click(); await page.waitForTimeout(80); assert.ok(await overflowX(page) <= 0, m); }
    await page.getByRole("button", { name: "この期間の損益" }).first().click();
    assert.equal(await page.evaluate(() => localStorage.getItem("kabu-asset-mode")), "total");
    assert.deepEqual(page.errors, []);
  }],
  ["この期間の損益に、指数の線を並べられる・消せる", async () => {
    const page = await open();
    await page.getByRole("button", { name: "この期間の損益" }).first().click();
    await page.locator("[data-bench]").waitFor();
    assert.match(await page.locator("[data-bench-value]").innerText(), /[+-][\d,]+円/);
    const mine = yen(await page.locator("[data-bench-mine]").innerText()), total = yen(await page.getByText("（上の「この期間の損益」と同じ）").locator("b").innerText());
    assert.equal(mine, total);
    await page.getByRole("button", { name: "TOPIX連動ETF" }).click(); await page.locator("[data-bench]").waitFor();
    await page.locator("[data-bench-box]").getByRole("button", { name: "なし" }).click();
    assert.equal(await page.locator("[data-bench]").count(), 0);
    assert.deepEqual(page.errors, []);
  }],
  ["銘柄の株価チャートに、自分の売買と決めた線が出る", async () => {
    const page = await openApp({ stocks: [
      makeStock(0, { name: "売買した会社", avgPrice: 1020, trades: [{ id: "1", date: "2026-02-01", kind: "buy", shares: 100, price: 1010, initial: true }, { id: "2", date: "2026-05-01", kind: "buy", shares: 100, price: 1030 }, { id: "3", date: "2026-08-01", kind: "sell", shares: 100, price: 1060 }], plan: { exitPrice: 990 } }),
      makeStock(1, { name: "待ってる会社", status: "watch", shares: "", avgPrice: "", buyDate: "", plan: { step: "designed", entries: [{ label: "打診", price: 1000 }, { label: "本命", price: 300 }] } }),
    ] });
    const toAnalysis = async (n) => { await openCard(page, n); await page.locator("[data-overlay]").getByText("📊 分析", { exact: true }).click(); await page.locator("[data-overlay] [data-my-line]").first().waitFor({ state: "attached" }); }; // 水平な線は高さ0なので「見える」とは判定されない
    await toAnalysis("売買した会社");
    assert.equal(await page.locator('[data-my-trade="buy"]').count(), 2); assert.equal(await page.locator('[data-my-trade="sell"]').count(), 1);
    await page.getByText("撤退ライン 990").first().waitFor();
    assert.ok(await overflowX(page) <= 0);
    await page.getByLabel("閉じる").click();
    await toAnalysis("待ってる会社");
    assert.equal(await page.locator("[data-my-line]").count(), 1);
    await page.getByText("指値 本命 300円 は、この期間の値動きから離れている").waitFor();
    assert.deepEqual(page.errors, []);
  }],
  ["見比べ表は3つに切り替え、幅320でも収まる。目標株価は並べ替えない", async () => {
    const page = await openApp({ width: 320, stocks: [makeStock(0, { name: "とても長い名前の会社ホールディングス", fundamentals: { per: 12.34, pbr: 1.234, roe: 0.1024 } }), makeStock(1, { name: "ふたつめ", fundamentals: { per: 30 } })] });
    await openTab(page, "分析");
    const t = page.locator("[data-compare]"); await t.waitFor();
    const first = () => t.locator("tbody tr").first().innerText();
    assert.match(await first(), /12\.3倍[\s\S]*1\.23倍/);
    await t.getByText("PER").click(); assert.match(await first(), /ふたつめ/);
    for (const [g, head] of [["収益性・財務", "ROE"], ["目標株価", "差"], ["株価の指標", "PBR"]]) {
      await page.getByRole("button", { name: g }).click();
      await t.locator("th", { hasText: head }).waitFor();
      assert.match(await first(), /とても長い/); // 切り替えたら図鑑No.順に戻る
      assert.ok(await overflowX(page) <= 0);
      assert.ok(await t.evaluate((e) => e.scrollWidth <= e.parentElement.clientWidth + 1));
      if (g === "目標株価") { await t.locator("th", { hasText: head }).click(); assert.match(await first(), /とても長い/); await page.getByText("この図鑑からの売買推奨ではありません").first().waitFor(); }
    }
    assert.deepEqual(page.errors, []);
  }],
  ["詳細の分析タブではヘッダーが小さく、名前がボタンに被らない", async () => {
    const page = await openApp({ width: 320, stocks: [makeStock(0, { name: "とても長い名前の会社ホールディングス" })] });
    await openCard(page, "とても長い");
    const ov = page.locator("[data-overlay]"), tabY = async () => (await ov.getByText("📊 分析", { exact: true }).boundingBox()).y;
    const y0 = await tabY();
    await ov.getByText("📊 分析", { exact: true }).click();
    await ov.locator('[data-hero="small"]').waitFor();
    assert.ok(await tabY() < y0 - 150, `${y0} → ${await tabY()}`);
    const n = await ov.locator('[data-hero="small"]').getByText("とても長い").boundingBox(), b = await page.getByTitle("カードを裏返す").boundingBox();
    assert.ok(n.x + n.width <= b.x, "名前がボタンに被っている");
    await ov.getByText("🔬 研究", { exact: true }).click();
    assert.equal(await ov.locator('[data-hero="small"]').count(), 0);
    assert.deepEqual(page.errors, []);
  }],
  ["説明は「？」で開く。推奨ではない旨は開かなくても見える", async () => {
    const page = await open();
    await page.getByText("良し悪しの判定や売買の推奨ではありません").first().waitFor();
    assert.equal(await page.getByText("その日の終値に掛けて再現").count(), 0);
    await page.getByRole("button", { name: "計算のしかた" }).last().click();
    await page.getByText("その日の終値に掛けて再現").waitFor();
  }],
  ["何に投資しているか: 国・地域／タイプ／銘柄 を金額の割合で切り替えられる", async () => {
    const page = await openApp({ stocks, width: 320 });
    await openTab(page, "分析"); await page.locator('[data-asset-tab="all"]').click(); await page.locator("[data-mix]").waitFor();
    // 1000株×1050円=105万 / 小さい会社 10.5万 / ドル 2株×$1050×150円=31.5万 → 合計147万
    await page.locator("[data-mix]").getByRole("button", { name: "タイプ" }).click();
    assert.match(await page.locator('[data-mix-row="build"]').innerText(), /1,050,000円[\s\S]*71\.4%/);
    await page.locator("[data-mix]").getByRole("button", { name: "銘柄" }).click();
    assert.equal(await page.locator("[data-mix-row]").count(), 3);
    assert.ok(await overflowX(page) <= 0); assert.equal(await page.getByRole("button", { name: /パーティ/ }).count(), 0); assert.deepEqual(page.errors, []);
  }],
  ["期間の内わけは、ふだんは結果だけ。押すと足し算が出る", async () => {
    const page = await open(320);
    await page.locator('[data-row="この期間の損益"]').waitFor(); assert.equal(await page.getByText("＝ この期間の損益").count(), 0); await page.getByText("％は取得額比", { exact: false }).first().waitFor();
    await page.getByRole("button", { name: "▼ 内わけを見る" }).last().click(); await page.getByText("＝ この期間の損益").waitFor();
    // 開いた内わけの数字が、枠の右からはみ出さない
    assert.ok(await page.getByText("＝ この期間の損益").evaluate((e) => { const row = e.parentElement, box = row.parentElement; return row.lastElementChild.getBoundingClientRect().right <= box.getBoundingClientRect().right - 8; })); assert.ok(await overflowX(page) <= 0);
  }],
]);
