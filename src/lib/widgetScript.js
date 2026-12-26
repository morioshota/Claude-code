/* 📱 Scriptable(無料アプリ)に貼るウィジェットのコード。☁️同期の画面で、鍵を埋めこんで渡す。
   数字・お知らせ・絵はすべて api/widget.js が作るので、見た目の中身を変えても貼り直しは要らないことが多い */
export const widgetScript = (origin, key) => `// 銘柄図鑑 KABU DEX ウィジェット（中サイズ用）
// この中の KEY は「見るだけの鍵」です。人に渡さないでください
const URL_BASE = ${JSON.stringify(origin)};
const KEY = ${JSON.stringify(key)};

const fm = FileManager.local();
const cache = fm.joinPath(fm.libraryDirectory(), "kabu-dex-widget.json");
let data = null, note = "";
try {
  const req = new Request(URL_BASE + "/api/widget");
  req.headers = { Authorization: "Bearer " + KEY };
  req.timeoutInterval = 20;
  const got = await req.loadJSON();
  if (req.response.statusCode === 200) { data = got; fm.writeString(cache, JSON.stringify(got)); }
  else note = got.error || "読み込めませんでした";
} catch (e) { note = "通信できませんでした"; }
if (!data && fm.fileExists(cache)) { try { data = JSON.parse(fm.readString(cache)); } catch (e) {} }

const w = new ListWidget();
w.url = URL_BASE;
w.backgroundColor = new Color("#0b0e1f");
w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
const text = (box, s, font, color) => {
  const t = box.addText(String(s));
  t.font = font; t.textColor = new Color(color); t.lineLimit = 1; t.minimumScaleFactor = 0.5;
  return t;
};
if (!data) {
  text(w, "銘柄図鑑", Font.boldSystemFont(14), "#f2f4ff");
  w.addSpacer(4);
  text(w, note, Font.systemFont(12), "#ff9d8a");
} else if (config.widgetFamily === "small") {
  text(w, "中サイズ（横長）で", Font.systemFont(12), "#f2f4ff");
  text(w, "置いてください", Font.systemFont(12), "#f2f4ff");
} else {
  w.backgroundImage = Image.fromData(Data.fromBase64String(data.bg));
  w.setPadding(13, 17, 12, 14);
  const row = w.addStack();
  row.topAlignContent();
  const left = row.addStack();
  left.layoutVertically();
  left.size = new Size(208, 0);
  text(left, data.title, Font.mediumSystemFont(11), "#a3abcf");
  text(left, data.value, Font.boldSystemFont(28), "#f2f4ff");
  left.addSpacer();
  for (const r of data.rows) {
    const line = left.addStack();
    line.centerAlignContent();
    const label = line.addStack();
    label.size = new Size(56, 0);
    text(label, r.label, Font.mediumSystemFont(12), "#a3abcf");
    label.addSpacer();
    text(line, r.main, Font.boldSystemFont(13), r.color);
    line.addSpacer(5);
    text(line, r.pct, Font.mediumSystemFont(11), r.color);
    line.addSpacer();
    left.addSpacer(2);
  }
  left.addSpacer();
  const news = left.addStack();
  data.notices.forEach((n, i) => {
    if (i) news.addSpacer(9);
    text(news, n.text, Font.mediumSystemFont(11), n.color);
  });
  news.addSpacer();
  row.addSpacer();
  const time = text(row, (note ? "⚠️ 前回 " : data.time ? "遅延 " : "") + data.time, Font.mediumSystemFont(10), "#dfe4ff");
  time.shadowColor = new Color("#000000", 0.7);
  time.shadowRadius = 2;
}
Script.setWidget(w);
if (!config.runsInWidget) await w.presentMedium();
Script.complete();
`;
