/* 🌳積立の読み書きと、基準価額の取得(端末に1時間おぼえる) */
import { useEffect, useMemo, useState } from "react";
import { storage } from "./storage.js";
import { today } from "./util.js";
import { FUNDS_KEY, normFunds, fundSummary, peakOf } from "./funds.js";

const TTL = 3600e3, pk = (id) => `kabu-fundpx:${id}`;
const read = (id) => { try { return JSON.parse(localStorage.getItem(pk(id)) || "null"); } catch (e) { return null; } };
export const loadFunds = async () => { try { const r = await storage.get(FUNDS_KEY); return normFunds(r && r.value ? JSON.parse(r.value) : null); } catch (e) { return normFunds(null); } };

async function fetchPrice(id, force) {
  const c = read(id);
  if (!force && c && Date.now() - c.at < TTL) return c.points;
  try {
    const r = await fetch(`/api/fund?id=${id}${force ? `&_=${Date.now()}` : ""}`);
    if (r.ok) { const j = await r.json(); if (Array.isArray(j.points) && j.points.length) { try { localStorage.setItem(pk(id), JSON.stringify({ at: Date.now(), points: j.points })); } catch (e) { /* 容量不足は無視 */ } return j.points; } }
  } catch (e) { /* 通信できないときは前の値段のまま */ }
  return c ? c.points : null;
}
const post = async (body) => { const r = await fetch("/api/fund", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); if (!r.ok) throw new Error("ファンドを調べられませんでした。通信を確かめて、もう一度お試しください"); return r.json(); };
export const findFunds = async (names) => (await post({ names })).found || {};
export const searchFund = async (q) => (await post({ q })).list || [];
export const fetchFundPrice = fetchPrice;

export function useFunds(version) {
  const [funds, setFunds] = useState(null), [px, setPx] = useState({}), [n, setN] = useState(0);
  useEffect(() => { loadFunds().then(setFunds); }, [version]);
  const ids = funds ? [...new Set([...funds.tx.map((t) => t.fund), ...funds.plans.map((p) => p.fund)])].filter((f) => /^[mr]\d+$/.test(f)).sort() : [];
  const sig = ids.join(",");
  useEffect(() => {
    if (!sig) return undefined;
    let alive = true;
    const run = () => Promise.all(ids.map((id) => fetchPrice(id, n > 0).then((p) => [id, p]))).then((l) => { if (alive) setPx(Object.fromEntries(l.filter(([, p]) => p))); });
    run();
    const back = () => { if (document.visibilityState === "visible") run(); };
    document.addEventListener("visibilitychange", back);
    return () => { alive = false; document.removeEventListener("visibilitychange", back); };
  }, [sig, n]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = !!funds && ids.every((id) => px[id]);
  const day = today();
  const sum = useMemo(() => (funds ? { ...fundSummary(funds, px, day), ...peakOf(funds, px, day), priced: ready } : null), [funds, px, day, ready]);
  // 保存に失敗したら画面の内容も変えない(不変条件4と同じ考え方)
  const save = async (next) => { const v = normFunds(next); await storage.set(FUNDS_KEY, JSON.stringify(v)); setFunds(v); };
  return { funds, px, sum, ready, save, reload: () => setN((x) => x + 1), setFunds };
}
