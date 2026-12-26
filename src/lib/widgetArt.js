/* 📱 ウィジェットの背景の絵(サーバー用)。タイプの風景＋日替わりのモンスター＋左を暗くする幕を1枚のPNGにする。
   ⚠ ドットの絵を iPhone 側で拡大するとぼやけるので、ここで中サイズの実寸(3倍密度)まで大きくしてから渡す */
import { deflateSync, crc32 as zcrc } from "node:zlib";
import { scenePixels, SCENE_W, SCENE_H } from "./scenery.js";
import { buildPixels } from "./sprites.js";

export const ART_W = 1014, ART_H = 474; // 338×158 の3倍
const DOT = ART_W / SCENE_W;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

const TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = zcrc || ((b) => { let c = 0xffffffff; for (const v of b) c = TABLE[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; });
const chunk = (type, data) => {
  const b = Buffer.concat([Buffer.from(type), data]), len = Buffer.alloc(4), sum = Buffer.alloc(4);
  len.writeUInt32BE(data.length); sum.writeUInt32BE(crc(b) >>> 0);
  return Buffer.concat([len, b, sum]);
};
/* rgb: 1画素3バイト。上の行との差で書く(ドット絵は同じ行が続くので小さくなる) */
export function encodePng(rgb, w, h) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    const o = y * (w * 3 + 1); raw[o] = 2;
    for (let i = 0; i < w * 3; i++) raw[o + 1 + i] = (rgb[y * w * 3 + i] - (y ? rgb[(y - 1) * w * 3 + i] : 0)) & 255;
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

export function widgetArt(stock, phase) {
  const rgb = Buffer.alloc(ART_W * ART_H * 3);
  const scene = scenePixels(stock ? stock.type : "metal", phase);
  const top = Math.round((SCENE_H * DOT - ART_H) * 0.88); // 地面が下のほうに来るように切り取る
  const veil = [11, 14, 31];
  for (let y = 0; y < ART_H; y++) {
    const sy = Math.min(SCENE_H - 1, Math.floor((y + top) / DOT));
    for (let x = 0; x < ART_W; x++) {
      const c = scene[sy * SCENE_W + Math.min(SCENE_W - 1, Math.floor(x / DOT))];
      const t = x / ART_W, a = t < 0.48 ? 0.94 : t > 0.82 ? 0 : 0.94 * (1 - (t - 0.48) / 0.34);
      const o = (y * ART_W + x) * 3;
      for (let k = 0; k < 3; k++) rgb[o + k] = Math.round(c[k] + (veil[k] - c[k]) * a);
    }
  }
  if (stock) {
    const { grid } = buildPixels(stock, false);
    const h = grid.length, w = Math.max(...grid.map((r) => r.length));
    const s = Math.min(10, Math.floor(330 / h), Math.floor(330 / w)); // 右上の時刻に重ならない高さまで
    const x0 = Math.min(ART_W - 36 - w * s, Math.round(ART_W * 0.83 - (w * s) / 2)), y0 = ART_H - 72 - h * s;
    grid.forEach((row, gy) => row.forEach((c, gx) => {
      if (!c) return;
      const v = hex(c);
      for (let y = y0 + gy * s; y < y0 + (gy + 1) * s; y++) for (let x = x0 + gx * s; x < x0 + (gx + 1) * s; x++) { const o = (y * ART_W + x) * 3; rgb[o] = v[0]; rgb[o + 1] = v[1]; rgb[o + 2] = v[2]; }
    }));
  }
  return encodePng(rgb, ART_W, ART_H);
}
