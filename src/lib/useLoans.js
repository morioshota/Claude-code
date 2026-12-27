/* 🏦 借入の読み書き(端末の中だけで計算。通信なし)。形は lib/loans.js */
import { useEffect, useMemo, useState } from "react";
import { storage } from "./storage.js";
import { today } from "./util.js";
import { LOANS_KEY, normLoans, loansSummary } from "./loans.js";

export const readLoans = async () => { try { const r = await storage.get(LOANS_KEY); return normLoans(r && r.value ? JSON.parse(r.value) : null); } catch (e) { return normLoans(null); } };
export function useLoans() {
  const [loans, setLoans] = useState(null), day = today();
  useEffect(() => { readLoans().then(setLoans); }, []);
  const sum = useMemo(() => (loans ? loansSummary(loans, day) : null), [loans, day]);
  // 保存に失敗したら画面の内容も変えない(不変条件4と同じ考え方)
  const save = async (next) => { const v = normLoans(next); await storage.set(LOANS_KEY, JSON.stringify(v)); setLoans(v); };
  return { loans, sum, save, setLoans };
}
