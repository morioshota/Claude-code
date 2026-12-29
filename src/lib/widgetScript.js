/* 📱 Scriptable(無料アプリ)に貼るウィジェットのコード。☁️同期の画面で、鍵を埋めこんで渡す。
   数字・お知らせ・絵・並べ方(lines)はすべて api/widget.js が作るので、中身や配置を変えても貼り直しは要らない */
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
if (!data && fm.fileExists(cache)) { try { const old = JSON.parse(fm.readString(cache)); if (old.lines) data = old; } catch (e) {} }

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
  const left = row.addStack();
  left.layoutVertically();
  left.size = new Size(212, 0);
  // 並べ方はサーバーが決める（data.lines）。配置を変えても、このコードの貼り直しはいりません
  let warned = !note;
  for (const l of data.lines) {
    if (!l.cells) { if (l.gap === null) left.addSpacer(); else left.addSpacer(l.gap); continue; }
    const line = left.addStack();
    line.centerAlignContent();
    l.cells.forEach((c, i) => {
      if (i && !l.cells[i - 1].width) line.addSpacer(l.space || 5);
      let box = line;
      if (c.width) { box = line.addStack(); box.size = new Size(c.width, 0); }
      const head = !warned && (c.time || !data.lines.some((x) => x.cells && x.cells.some((y) => y.time))) ? "⚠️ 前回 " : "";
      if (head) warned = true;
      text(box, head + c.t, c.bold ? Font.boldSystemFont(c.size) : Font.mediumSystemFont(c.size), c.color);
      if (c.width) box.addSpacer();
    });
    line.addSpacer();
  }
  row.addSpacer();
}
Script.setWidget(w);
if (!config.runsInWidget) await w.presentMedium();
Script.complete();
`;
