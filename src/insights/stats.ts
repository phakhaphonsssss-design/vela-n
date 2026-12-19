// Small statistics helpers for the insight engine. Pure numbers, no app types.

export const mean = (xs: number[]) => xs.reduce((sum, x) => sum + x, 0) / xs.length;

/** 0-based ranks; equal values share the average rank. */
export function ranks(xs: number[]): number[] {
  const order = xs.map((value, at) => ({ value, at })).sort((a, b) => a.value - b.value);
  const out = new Array<number>(xs.length);
  for (let start = 0; start < order.length;) {
    let end = start;
    while (end < order.length && order[end].value === order[start].value) end++;
    for (let i = start; i < end; i++) out[order[i].at] = (start + end - 1) / 2;
    start = end;
  }
  return out;
}

/** Pearson correlation, or null when one side never changes. */
export function pearson(xs: number[], ys: number[]): number | null {
  if (xs.length < 2) return null;
  const mx = mean(xs);
  const my = mean(ys);
  let xy = 0, xx = 0, yy = 0;
  xs.forEach((x, i) => {
    xy += (x - mx) * (ys[i] - my);
    xx += (x - mx) ** 2;
    yy += (ys[i] - my) ** 2;
  });
  return xx && yy ? Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy))) : null;
}

export const spearman = (xs: number[], ys: number[]) => pearson(ranks(xs), ranks(ys));

/** How alike neighbouring days are (lag-1 autocorrelation). `days` are day numbers: only real neighbours count. Never below 0. */
export function dayToDayLikeness(days: number[], xs: number[]): number {
  const m = mean(xs);
  const spread = xs.reduce((sum, x) => sum + (x - m) ** 2, 0) / xs.length;
  let sum = 0, pairs = 0;
  for (let i = 1; i < xs.length; i++) {
    if (days[i] - days[i - 1] !== 1) continue;
    sum += (xs[i] - m) * (xs[i - 1] - m);
    pairs++;
  }
  return spread && pairs ? Math.max(0, Math.min(1, sum / pairs / spread)) : 0;
}

/**
 * Chance of a correlation at least this strong when nothing is related (two-sided t-test).
 * When both series drift slowly, neighbouring days repeat each other, so fewer days count.
 */
export function chanceOfCorrelation(r: number, days: number[], xs: number[], ys: number[]): number {
  const both = dayToDayLikeness(days, xs) * dayToDayLikeness(days, ys);
  const n = xs.length * (1 - both) / (1 + both);
  if (n <= 3) return 1;
  if (Math.abs(r) >= 1) return 0;
  return tTwoSided(r * Math.sqrt((n - 2) / (1 - r * r)), n - 2);
}

/** Two-sided p-value of Student's t. */
export const tTwoSided = (t: number, df: number) => incompleteBeta(df / 2, 0.5, df / (df + t * t));

// Lanczos approximation of ln(gamma(x)), x > 0
function logGamma(x: number): number {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.001208650973866179, -0.000005395239384953];
  const t = x + 5.5;
  const series = c.reduce((sum, k, i) => sum + k / (x + i + 1), 1.000000000190015);
  return (x + 0.5) * Math.log(t) - t + Math.log(2.5066282746310005 * series / x);
}

// Regularized incomplete beta function by continued fraction (Lentz's method)
function incompleteBeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const front = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2)
    ? front * betaFraction(a, b, x) / a
    : 1 - front * betaFraction(b, a, 1 - x) / b;
}

function betaFraction(a: number, b: number, x: number): number {
  const safe = (v: number) => (Math.abs(v) < 1e-30 ? 1e-30 : v);
  let c = 1;
  let d = 1 / safe(1 - (a + b) * x / (a + 1));
  let h = d;
  for (let m = 1; m <= 300; m++) {
    const even = m * (b - m) * x / ((a + 2 * m - 1) * (a + 2 * m));
    d = 1 / safe(1 + even * d);
    c = safe(1 + even / c);
    h *= d * c;
    const odd = -(a + m) * (a + b + m) * x / ((a + 2 * m) * (a + 2 * m + 1));
    d = 1 / safe(1 + odd * d);
    c = safe(1 + odd / c);
    const step = d * c;
    h *= step;
    if (Math.abs(step - 1) < 1e-10) break;
  }
  return h;
}
