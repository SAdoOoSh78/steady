// Small, dependency-free statistics helpers.

export function present<T>(xs: (T | null | undefined)[]): T[] {
  return xs.filter((x): x is T => x !== null && x !== undefined && !(typeof x === "number" && Number.isNaN(x)));
}

export function sum(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0);
}

/** Mean of the values that are present; null when there are none. */
export function mean(xs: (number | null | undefined)[]): number | null {
  const v = present(xs).map(Number);
  return v.length ? sum(v) / v.length : null;
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function variance(xs: number[]): number | null {
  if (xs.length < 2) return null;
  const m = sum(xs) / xs.length;
  return sum(xs.map((x) => (x - m) ** 2)) / (xs.length - 1);
}

export function round(x: number | null | undefined, digits = 1): number | null {
  if (x == null || Number.isNaN(x)) return null;
  const f = 10 ** digits;
  return Math.round(x * f) / f;
}

export function clamp(x: number, lo = 0, hi = 100): number {
  return Math.min(hi, Math.max(lo, x));
}

export function pct(part: number, whole: number): number | null {
  return whole > 0 ? (part / whole) * 100 : null;
}

/** Pearson correlation; null with fewer than 3 pairs or zero variance. */
export function pearson(pairs: [number, number][]): number | null {
  if (pairs.length < 3) return null;
  const xs = pairs.map((p) => p[0]);
  const ys = pairs.map((p) => p[1]);
  const mx = sum(xs) / xs.length;
  const my = sum(ys) / ys.length;
  let num = 0, dx = 0, dy = 0;
  for (const [x, y] of pairs) {
    num += (x - mx) * (y - my);
    dx += (x - mx) ** 2;
    dy += (y - my) ** 2;
  }
  if (dx === 0 || dy === 0) return null;
  return num / Math.sqrt(dx * dy);
}

// ---------------------------------------------------------------------------
// Welch's t-test (two-sided) with an exact Student-t CDF via the regularised
// incomplete beta function (Numerical Recipes, betacf).
// ---------------------------------------------------------------------------

function lnGamma(z: number): number {
  const g = 7;
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lnGamma(1 - z);
  z -= 1;
  let x = c[0];
  for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
  const t = z + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}

function betacf(a: number, b: number, x: number): number {
  const MAXIT = 200, EPS = 3e-14, FPMIN = 1e-300;
  const qab = a + b, qap = a + 1, qam = a - 1;
  let c = 1, d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d; h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

function incompleteBeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b;
}

/** Two-sided p-value for a t statistic with df degrees of freedom. */
export function tTestPValue(t: number, df: number): number {
  return incompleteBeta(df / 2, 0.5, df / (df + t * t));
}

export interface GroupComparison {
  meanA: number | null;
  meanB: number | null;
  nA: number;
  nB: number;
  difference: number | null;
  /** Cohen's d using the pooled standard deviation. */
  effectSize: number | null;
  pValue: number | null;
  /** True only when both groups have enough data AND the difference is statistically and practically notable. */
  meaningful: boolean;
  /** Plain-language reason when no conclusion can be drawn. */
  note: string;
}

export const MIN_GROUP_SIZE = 5;

export function compareGroups(a: number[], b: number[], minN = MIN_GROUP_SIZE): GroupComparison {
  const nA = a.length, nB = b.length;
  const meanA = nA ? sum(a) / nA : null;
  const meanB = nB ? sum(b) / nB : null;
  const base: GroupComparison = {
    meanA, meanB, nA, nB,
    difference: meanA != null && meanB != null ? meanA - meanB : null,
    effectSize: null, pValue: null, meaningful: false, note: "",
  };
  if (nA < minN || nB < minN) {
    base.note = `Not enough data yet (needs at least ${minN} of each; have ${nA} and ${nB}).`;
    return base;
  }
  const vA = variance(a)!, vB = variance(b)!;
  const pooled = Math.sqrt(((nA - 1) * vA + (nB - 1) * vB) / (nA + nB - 2));
  base.effectSize = pooled > 0 ? (meanA! - meanB!) / pooled : 0;
  const se = Math.sqrt(vA / nA + vB / nB);
  if (se === 0) {
    base.pValue = meanA === meanB ? 1 : 0;
  } else {
    const t = (meanA! - meanB!) / se;
    const df = (vA / nA + vB / nB) ** 2 / ((vA / nA) ** 2 / (nA - 1) + (vB / nB) ** 2 / (nB - 1));
    base.pValue = tTestPValue(Math.abs(t), df);
  }
  base.meaningful = base.pValue < 0.05 && Math.abs(base.effectSize) >= 0.5;
  base.note = base.meaningful
    ? "Statistically notable difference in your records (p < 0.05, effect size ≥ 0.5). This is an association, not proof of cause."
    : "No statistically notable difference in your records so far.";
  return base;
}
