export function answersForSecret(lo: number, hi: number, secret: number): string {
  const out: string[] = [];
  while (hi - lo !== 0) {
    const d = hi - lo;
    const m = lo + Math.floor(d / 2);
    const ans = secret > m ? "y" : "n";
    out.push(ans);
    if (ans === "y") lo = m + 1; else hi = m;
  }
  return out.join("\n") + "\n";
}
