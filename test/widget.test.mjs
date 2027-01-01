/* 📱 ウィジェット: 鍵・中身・絵・Scriptableのコード   node test/widget.test.mjs */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { mockRedis } from "./sync-mock.mjs";
process.env.SYNC_SETUP_CODE = "x";
const { default: sync, __setRedis } = await import("../api/sync.js");
const { default: widget } = await import("../api/widget.js");
const { widgetData, widgetLayout, noticesOf, mascotOf } = await import("../src/lib/widgetData.js");
const { daySummary, dayTotalJpy } = await import("../src/lib/daily.js");
const { quoteAtText } = await import("../src/lib/quotes.js");
const { widgetScript } = await import("../src/lib/widgetScript.js");

const redis = mockRedis(); __setRedis(redis);
const call = async (h, url, { method = "GET", headers = {}, body } = {}) => {
  const out = { status: 200, body: "" };
  await h({ url, method, headers: { host: "localhost", ...headers }, body }, { set statusCode(v) { out.status = v; }, setHeader() {}, end(b) { out.body = b; } });
  return { status: out.status, json: JSON.parse(out.body) };
};
const exp = String(Date.now() + 80 * 864e5);
redis.m.set("kd:secret", "s");
const cookie = `kd_s=${exp}.${crypto.createHmac("sha256", "s").update(exp).digest("base64url")}`;
const key = (op, logged = true) => call(sync, "/api/sync?a=widget-key", { method: "POST", headers: logged ? { cookie } : {}, body: { op } });
const get = (k) => call(widget, "/api/widget", { headers: k ? { authorization: `Bearer ${k}` } : {} });

const D = "2026-12-24";
const st = (id, x = {}) => ({ id, no: 1, name: `会社${id}`, code: "1301", type: "build", status: "hold", shares: 100, avgPrice: 1000, buyDate: "2026-01-05", logs: [], noteCount: 3, bullets: ["ひみつの強気材料"], hypothesis: "ひみつの仮説", ...x });
const q = (close, prev, currency = "JPY", date = D) => ({ close, prevClose: prev, currency, date, time: "15:30:00" });
let n = 0; const t = async (name, f) => { await f(); n++; console.log("✓", name); };

await t("鍵: ログインしないと作れない・鍵が無い/違うと読めない", async () => {
  assert.equal((await key("issue", false)).status, 401);
  assert.equal((await get()).status, 401);
  assert.equal((await get("kdw_wrong")).status, 401);
});
await t("鍵: 作ると読める。鍵そのものは保存しない。作り直す・止めると前の鍵は使えない", async () => {
  redis.m.set("kd:doc", JSON.stringify({ stocks: [st("a"), st("b", { code: "VOO", type: "basket", shares: 2, avgPrice: 100 })] }));
  globalThis.fetch = async (u) => { const s = decodeURIComponent(u); const fx = s.includes("JPY=X"), us = s.includes("VOO");
    return { ok: true, status: 200, json: async () => ({ chart: { result: [{ meta: { regularMarketPrice: fx ? 150 : us ? 110 : 1100, chartPreviousClose: us ? 100 : 1050, currency: us ? "USD" : "JPY", regularMarketTime: Date.parse(`${D}T06:30:00Z`) / 1000, gmtoffset: 32400 } }] } }) }; };
  const k = (await key("issue")).json.key;
  assert.ok(![...redis.m.values()].some((v) => v.includes(k)));
  const r = await get(k);
  assert.equal(r.status, 200);
  assert.equal(r.json.value, "¥143,000"); // 110,000円 ＋ 220ドル×150
  assert.ok(!JSON.stringify({ ...r.json, bg: "" }).includes("ひみつ")); // 図鑑の中身は返さない
  const png = Buffer.from(r.json.bg, "base64");
  assert.equal(png.subarray(1, 4).toString(), "PNG"); assert.equal(png.readUInt32BE(16), 1014); assert.ok(png.length < 300e3, `${png.length}`);
  assert.equal((await call(sync, "/api/sync?a=pull", { method: "POST", headers: { authorization: `Bearer ${k}` }, body: {} })).status, 401); // この鍵では図鑑本体は読めない
  const k2 = (await key("issue")).json.key;
  assert.equal((await get(k)).status, 401); assert.equal((await get(k2)).status, 200);
  await key("revoke"); assert.equal((await get(k2)).status, 401);
  assert.equal((await key("status")).json.createdAt, null);
});
await t("数字: 円とドル・レートなし・株価の未取得・前の取引日・保有なし", async () => {
  const S = [st("a"), st("b", { shares: 1, avgPrice: 100 })], Q = { a: q(1100, 1050), b: q(90, 100, "USD") };
  const d = widgetData(S, Q, 150, D);
  assert.equal(d.value, "¥123,500"); assert.equal(d.title, "保有資産");
  assert.deepEqual(d.rows.map((r) => [r.label, r.main]), [["今日", "+¥3,500"], ["含み損益", "+¥8,500"]]);
  assert.equal(widgetData(S, Q, null, D).title, "保有資産（円の株だけ）");
  assert.equal(widgetData(S, { a: Q.a }, 150, D).title, "保有資産（1銘柄 未取得）");
  const old = widgetData(S, Q, 150, "2026-12-26"); assert.equal(old.rows[0].label, "12/24"); assert.equal(old.time, "12/24 15:30");
  assert.equal(widgetData([st("a")], { a: q(900, 950) }, null, D).rows[0].main, "-¥5,000");
  assert.equal(widgetData([st("w", { status: "watch" })], {}, null, D).value, "保有の記録なし");
});
await t("時刻は日本時間。日本と米国で新しいほうを出し、取引日の判定は現地の日付のまま", async () => {
  const S = [st("a"), st("b", { shares: 1, avgPrice: 100 })], Q = { a: { ...q(1100, 1050, "JPY", "2026-12-28"), jst: "2026-12-28 15:30" }, b: { ...q(90, 100, "USD", "2026-12-28"), time: "09:49:00", jst: "2026-12-28 23:49" } };
  assert.equal(widgetData(S, Q, 150, "2026-12-28").time, "23:49");
  Q.b = { ...Q.b, time: "16:00:00", jst: "2026-12-29 06:00" }; const d = widgetData(S, Q, 150, "2026-12-29"); assert.deepEqual([d.time, d.rows[0].label], ["06:00", "12/28"]);
  const us = daySummary(S, Q).find((c) => c.currency === "USD"), jp = daySummary(S, Q).find((c) => c.currency === "JPY"); assert.equal(quoteAtText(us), "12/28 の取引・日本時間 12/29 06:00 時点"); assert.equal(quoteAtText({ ...us, jst: "2026-12-28 23:49" }), "日本時間 12/28 23:49 時点"); assert.equal(quoteAtText(jp), "12/28 15:30 時点");
  const { quoteOf } = await import("../api/quote.js"), old = globalThis.fetch; globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ chart: { result: [{ meta: { regularMarketPrice: 1, chartPreviousClose: 1, currency: "USD", regularMarketTime: Date.parse("2026-12-28T21:00:00Z") / 1000, gmtoffset: -18000 } }] } }) });
  const r = (await quoteOf("VOO")).body; globalThis.fetch = old; assert.deepEqual([r.date, r.time.slice(0, 5), r.jst], ["2026-12-28", "16:00", "2026-12-29 06:00"]);
});
await t("今日の合計: 前の晩までの市場だけ。月曜の昼と連休明けは日本株だけ・土日は両方の金曜・日本が休みなら米国だけ", async () => {
  const S = [st("a"), st("b", { shares: 1, avgPrice: 100 })], Q = (j, u) => ({ a: q(1100, 1050, "JPY", j), b: q(90, 100, "USD", u) }), both = 5000 - 10 * 150, fund = { items: [{}], value: 500000, cost: 400000, pnl: 100000, dayPnl: 5000, date: "2026-12-10", noPrice: [] };
  for (const [name, j, u, now, label, want] of [["金曜の昼", "2026-12-18", "2026-12-17", "2026-12-18", "今日", both], ["土曜", "2026-12-18", "2026-12-18", "2026-12-19", "12/18", both], ["月曜の昼", "2026-12-21", "2026-12-18", "2026-12-21", "今日🇯🇵", 5000], ["月曜の夜", "2026-12-21", "2026-12-21", "2026-12-21", "今日", both],
    ["クリスマス明け", "2026-12-28", "2026-12-24", "2026-12-28", "今日🇯🇵", 5000], ["大みそかの米国(元日の朝)", "2026-12-30", "2026-12-31", "2027-01-01", "12/31🇺🇸", -1500], ["日本の大みそかの昼", "2026-12-30", "2026-12-30", "2026-12-31", "12/30", both], ["水曜が日本の祝日の翌朝", "2026-12-15", "2026-12-16", "2026-12-17", "12/16🇺🇸", -1500], ["正月明けの日本", "2027-01-04", "2026-12-31", "2027-01-04", "今日🇯🇵", 5000], ["日本が連休", "2026-12-30", "2027-01-04", "2027-01-04", "今日🇺🇸", -1500]]) {
    for (const f of [null, fund]) { const r = widgetData(S, Q(j, u), 150, now, f).rows[0]; assert.deepEqual([r.label, Number(r.main.replace(/[^\d-]/g, ""))], [label, want], name); }
    const sums = daySummary(S, Q(j, u)), c = dayTotalJpy(sums, 150); assert.equal(c.pnl, want, name); assert.equal(c.value, 110000 + 90 * 150); assert.equal(!!c.note, label.length > 5 || /🇯🇵|🇺🇸/u.test(label), name);
  }
  assert.match(dayTotalJpy(daySummary(S, Q("2026-12-28", "2026-12-24")), 150).note, /^米国株は新しい取引がないため、合計に入れていません（最後は12\/24）$/);
});
await t("積立があれば総資産。基準価額が株の取引日に追いつくまでは、今日のぶんに入れない", async () => {
  const fund = (date) => ({ items: [{}], value: 500000, cost: 400000, pnl: 100000, dayPnl: 5000, date, noPrice: [] }), Q = { a: q(1100, 1050) };
  let d = widgetData([st("a")], Q, null, D, fund(D)); assert.equal(d.title, "総資産"); assert.equal(d.value, "¥610,000"); assert.deepEqual(d.rows.map((r) => r.main), ["+¥10,000", "+¥110,000"]);
  d = widgetData([st("a")], Q, null, D, fund("2026-12-23")); assert.equal(d.rows[0].main, "+¥5,000");
  assert.equal(widgetData([], {}, null, D, fund(D)).value, "¥500,000");
});
await t("お知らせ: 事実だけ・大事な順に2つまで・売買を勧める言葉なし", async () => {
  const S = [st("a"), st("c", { status: "watch", plan: { entries: [{ label: "打診", price: 1000 }] } }), st("e", { earnings: [{ date: "2026-12-27" }] })];
  const N = (s, Q) => noticesOf(s, Q, D).map((x) => x.text);
  assert.deepEqual(N(S, { a: q(900, 950), c: q(990, 1000), e: q(1100, 1100) }), ["⚠️ ライン超過 1件", "👀 ねらいめ到達 1件"]);
  assert.deepEqual(N([S[2]], { e: q(1100, 1100) }), ["🗓 会社e 決算まで3日"]);
  assert.deepEqual(N([st("a")], { a: q(1100, 1100) }), ["お知らせなし"]);
});
await t("日替わりの1匹: その日のうちは同じ・次の日は交代・とくべつキャラは後回し", async () => {
  const S = [st("a", { code: "1301" }), st("b", { code: "1302" }), st("s", { code: "1303", special: "x" })];
  assert.equal(mascotOf(S, D).id, mascotOf(S, D).id);
  assert.deepEqual([...new Set(["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"].map((d) => mascotOf(S, d).id))].sort(), ["a", "b"]);
});
await t("配置: 時刻は左上の1行目・右上には出さない・前のコード用の項目も残す", () => {
  const d = widgetData([st("a")], { a: q(1100, 1050) }, null, D), l = widgetLayout(d), c = l.lines.filter((x) => x.cells);
  assert.deepEqual([l.time, l.title, l.value, l.rows], ["", `${d.title}　遅延 ${d.time}`, d.value, d.rows]);
  assert.equal(c[0].cells[0].t, `遅延 ${d.time}`); assert.ok(c[0].cells[0].time); assert.equal(c[1].cells[0].t, d.title); assert.equal(c[2].cells[0].t, d.value);
  assert.deepEqual(c.at(-1).cells.map((x) => x.t), d.notices.map((n) => n.text));
  const none = widgetLayout(widgetData([], {}, null, D)); assert.ok(!none.lines.some((x) => x.cells?.some((y) => y.time))); assert.doesNotMatch(none.title, /遅延/);
});
await t("コード: 文法が正しい", () => { new (Object.getPrototypeOf(async () => {}).constructor)(widgetScript("https://example.com", "kdw_a")); });
console.log(`${n}件 OK`);
