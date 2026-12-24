/* テストをまとめて動かす。 npm test = 計算・同期 ／ npm run test:ui = 画面(本物のブラウザ) */
import { readdirSync } from "node:fs";
import { execFile } from "node:child_process";
const ui = process.argv[2] === "ui";
const files = readdirSync("test").filter((f) => (ui ? /^ui-(?!helper).*\.mjs$/ : /\.test\.mjs$/).test(f));
let bad = 0;
await Promise.all(files.map((f) => new Promise((done) => {
  execFile("node", [`test/${f}`], { timeout: 120e3 }, (err, out, errOut) => {
    if (err) bad++;
    console.log(`${err ? "✗" : "✓"} ${f}${ui || err ? `\n${out}${err ? errOut : ""}` : ""}`);
    done();
  });
})));
console.log(bad ? `\n${bad}個のテストが失敗` : `\n全部OK（${files.length}個）`);
process.exit(bad ? 1 : 0);
