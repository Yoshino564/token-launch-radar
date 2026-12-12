// Token Radar v7 rebuild (Iris) — value + odds model, board and farm costing.
// Everything is fitted from the sealed snapshot at run time: no hardcoded
// list of names, no hardcoded board. Method (see dashboard/0-method.md):
//   value: OLS log10(market cap) on log10(TVL) over live traded peers.
//   odds:  age-only logistic on ln(1 + age in years), coding B.
//   rank:  EV = launch value x odds; off-list rows at half value.
//   farm:  $5,000 deposit, 12-week horizon, pro-rata drop, costed verdicts.

export interface Protocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
}

export interface FarmPlan {
  drop_usd: number;
  fees_usd: number;
  opportunity_usd: number;
  net_usd: number;
  net_per_hour_usd: number;
  verdict: 'FARM' | 'MARGINAL' | 'SKIP';
}

export interface BoardRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  rank: number;
  implied_value_usd: number;
  launch_value_usd: number;
  odds: number;
  ev_usd: number;
  age_days: number | null;
  age_unknown: boolean;
  off_list: boolean;
  watchlisted: boolean;
  farm: FarmPlan;
  farm_steps: string[];
  p25_usd: number;
  p75_usd: number;
  p10_usd: number;
  p90_usd: number;
  flag: string | null;
}

export interface ValueFit {
  intercept: number;
  slope: number;
  n: number;
  looMeanMiss: number;
  looMedianMiss: number;
  wfAbMeanMiss: number;
  wfAbMedianMiss: number;
  wfBaMeanMiss: number;
  wfBaMedianMiss: number;
}

export interface OddsFit {
  intercept: number;
  slope: number;
  n: number;
  launched: number;
  cvBrier: number;
  baseBrier: number;
  auc: number;
}

export interface RadarData {
  as_of: string;
  floor_usd: number;
  board_median_age_days: number;
  value: ValueFit;
  odds: OddsFit;
  counts: { protocols: number; watchlist: number; board: number; live: number; tokenNoMcap: number; excluded: number };
  farmVerdicts: { FARM: number; MARGINAL: number; SKIP: number };
  rows: BoardRow[];
}

export const MULTIPLE_FLOOR = 0.03;
export const OFF_LIST_FACTOR = 0.5;
export const DEPOSIT_USD = 5000;
export const HORIZON_WEEKS = 12;
export const RISK_FREE = 0.04;
export const ACTIVE_HOURS = 2;
export const POOL_SHARE = 0.1;
// Walk-forward held-out residual bounds in log10 (calibrated, see 0-method.md).
export const P25_LOG = -0.514;
export const P75_LOG = 0.511;
export const P10_LOG = -1.091;
export const P90_LOG = 0.905;

const LOG10 = Math.log10;
const sigmoid = (z: number): number => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (!listedAt) return null;
  const a = Date.parse(asOf + 'T00:00:00Z');
  const b = Date.parse(listedAt + 'T00:00:00Z');
  return Math.max(0, Math.round((a - b) / 86400000));
}

function ols(xs: number[], ys: number[]): { intercept: number; slope: number } {
  const n = xs.length;
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    sx += xs[i];
    sy += ys[i];
    sxx += xs[i] * xs[i];
    sxy += xs[i] * ys[i];
  }
  const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx);
  return { intercept: (sy - slope * sx) / n, slope };
}

function missStats(pred: number[], truth: number[]): { mean: number; median: number } {
  const errs = pred.map((p, i) => Math.abs(p - truth[i])).sort((a, b) => a - b);
  const mean = errs.reduce((s, e) => s + e, 0) / errs.length;
  const mid = errs.length >> 1;
  const median = errs.length % 2 === 0 ? (errs[mid - 1] + errs[mid]) / 2 : errs[mid];
  return { mean: 10 ** mean, median: 10 ** median };
}

function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    // Math.imul: plain `*` loses low bits above 2^53, breaking the hash.
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

// Logistic regression by Newton (IRLS), features standardised inside, then
// un-standardised so the returned coefficients are on the raw scale.
function fitLogit(X: number[][], y: number[]): { intercept: number; slope: number } {
  const n = X.length;
  const d = X[0].length;
  const mu: number[] = [];
  const sd: number[] = [];
  for (let j = 0; j < d; j++) {
    let m = 0;
    for (let i = 0; i < n; i++) m += X[i][j];
    m /= n;
    let v = 0;
    for (let i = 0; i < n; i++) v += (X[i][j] - m) ** 2;
    v = Math.sqrt(v / n) || 1;
    mu.push(m);
    sd.push(v);
  }
  const Z: number[][] = X.map((row) => [1, ...row.map((v, j) => (v - mu[j]) / sd[j])]);
  const base = y.reduce((s, v) => s + v, 0) / n;
  let b = new Array(d + 1).fill(0);
  b[0] = Math.log(Math.max(1e-9, base / Math.max(1e-9, 1 - base)));
  for (let iter = 0; iter < 100; iter++) {
    const p = Z.map((row) => sigmoid(row.reduce((s, v, j) => s + v * b[j], 0)));
    const w = p.map((v) => Math.max(1e-9, v * (1 - v)));
    const g = new Array(d + 1).fill(0);
    for (let i = 0; i < n; i++) for (let j = 0; j <= d; j++) g[j] += Z[i][j] * (y[i] - p[i]);
    const H: number[][] = [];
    for (let j = 0; j <= d; j++) {
      H.push(new Array(d + 1).fill(0));
      for (let k = 0; k <= d; k++) {
        let s = 0;
        for (let i = 0; i < n; i++) s += Z[i][j] * Z[i][k] * w[i];
        H[j][k] = s;
      }
    }
    // Solve H * step = g by Gaussian elimination (tiny system).
    const A = H.map((row, j) => [...row, g[j]]);
    for (let col = 0; col <= d; col++) {
      let piv = col;
      for (let r = col + 1; r <= d; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
      [A[col], A[piv]] = [A[piv], A[col]];
      const div = A[col][col];
      for (let k = col; k <= d + 1; k++) A[col][k] /= div;
      for (let r = 0; r <= d; r++) {
        if (r === col) continue;
        const f = A[r][col];
        for (let k = col; k <= d + 1; k++) A[r][k] -= f * A[col][k];
      }
    }
    const step = A.map((row) => row[d + 1]);
    let maxStep = 0;
    for (let j = 0; j <= d; j++) {
      b[j] += step[j];
      maxStep = Math.max(maxStep, Math.abs(step[j]));
    }
    if (maxStep < 1e-10) break;
  }
  const slope = b[1] / sd[0];
  const intercept = b[0] - (b[1] * mu[0]) / sd[0];
  return { intercept, slope };
}

function aucScore(p: number[], y: number[]): number {
  const order = p.map((v, i) => i).sort((a, b) => p[a] - p[b]);
  const ranks = new Array(p.length).fill(0);
  let i = 0;
  while (i < order.length) {
    let j = i;
    while (j + 1 < order.length && p[order[j + 1]] === p[order[i]]) j++;
    const avg = (i + 1 + j + 1) / 2;
    for (let k = i; k <= j; k++) ranks[order[k]] = avg;
    i = j + 1;
  }
  const n1 = y.filter((v) => v === 1).length;
  const n0 = y.length - n1;
  let s = 0;
  for (let k = 0; k < y.length; k++) if (y[k] === 1) s += ranks[k];
  return (s - (n1 * (n1 + 1)) / 2) / (n1 * n0);
}

const VERSION_RE = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_RE = /\b(wrapped|staked|staking)\b/i;
const EXCHANGES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
const BAD_CATEGORIES = new Set(['Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** A launch candidate: pre-token, and not a bridge, liquid-staking, restaking
 *  or CEX product, not a versioned pool, not a wrapped/staked receipt, and not
 *  an exchange's own product. A category that contains "bridge" in any form
 *  (Bridge, Canonical Bridge, Cross Chain Bridge) is a bridge product. */
export function isCandidate(p: Protocol): boolean {
  if (p.gecko_id !== null || p.symbol !== null || p.mcap_usd !== null) return false;
  if (p.category !== null && BAD_CATEGORIES.has(p.category)) return false;
  if (p.category !== null && p.category.toLowerCase().includes('bridge')) return false;
  if (VERSION_RE.test(p.name)) return false;
  if (WRAPPED_RE.test(p.name)) return false;
  if (EXCHANGES.some((e) => p.name.startsWith(e))) return false;
  return true;
}

const GAS_USD: Record<string, number> = { Ethereum: 7.0, Bitcoin: 3.5 };
const gasUsd = (chain: string): number => GAS_USD[chain] ?? 0.5;

export function farmCosting(evUsd: number, tvlUsd: number, firstChain: string): FarmPlan {
  const drop = POOL_SHARE * evUsd * (DEPOSIT_USD / tvlUsd);
  const fees = 6 * gasUsd(firstChain) + 5;
  const opportunity = (DEPOSIT_USD * RISK_FREE * HORIZON_WEEKS) / 52;
  const net = drop - fees - opportunity;
  const netPerHour = net / ACTIVE_HOURS;
  const verdict = netPerHour >= 20 ? 'FARM' : netPerHour >= 0 ? 'MARGINAL' : 'SKIP';
  return {
    drop_usd: round2(drop),
    fees_usd: round2(fees),
    opportunity_usd: round2(opportunity),
    net_usd: round2(net),
    net_per_hour_usd: round2(netPerHour),
    verdict,
  };
}

const round2 = (v: number): number => Math.round(v * 100) / 100;

const ACTION_VERB: Record<string, string> = {
  Dexs: 'add liquidity to',
  Lending: 'lend into',
  CDP: 'open a vault in',
  'Yield Aggregator': 'deposit into a vault of',
  Perps: 'open a small hedged position on',
  'Prediction Market': 'place a small market position on',
  'Liquid Staking': 'stake with',
  'Options Vault': 'deposit into a vault of',
};
const actionVerb = (category: string | null): string =>
  (category !== null && ACTION_VERB[category]) || 'use';

/** Six concrete farm steps for one protocol, written from its own fields
 *  (name, category, first chain). Each step carries its cost and its time. */
export function farmSteps(p: Protocol): string[] {
  const chain = p.chains[0] ?? 'Ethereum';
  const verb = actionVerb(p.category);
  const cat = (p.category ?? 'protocol').toLowerCase();
  return [
    `Open a fresh wallet for this farm only, keep its seed phrase offline, and fund it with no more than the $5,000 deposit. Cost: under $3 of gas for the first transaction. Time: 5 minutes.`,
    `Bridge $100 of stablecoin to ${chain} and ${verb} ${p.name}'s ${cat} app with the full $5,000 deposit, then confirm the deposit on-chain. Cost: $100 of capital and about $4 of gas. Time: 15 minutes to set up.`,
    `Once a week, open ${p.name}'s app, check the position is still earning, and make one qualifying action such as a deposit, a swap or a vote. Cost: about $3 of gas a week. Time: 10 minutes a week.`,
    `Hold the position for at least 60 days so the activity counts in more than one snapshot; do not withdraw early. Cost: the $5,000 stays in the position. Time: 60 days.`,
    `Before you withdraw, open ${p.name}'s own points or rewards page and claim only from the link the protocol itself publishes. Cost: no fee to check, and never pay to claim. Time: 10 minutes.`,
    `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it. Cost: nothing but the log. Time: 5 minutes.`,
  ];
}

const SECURITY_FLAGS: Record<string, string> = {
  'k3-capital': 'Security flag: an sBOLD drain was reported for this protocol — check the incident report and the fix before farming.',
};

export function buildRadar(snapshot: Snapshot): RadarData {
  const { protocols, watchlist, floor_usd: floor, as_of } = snapshot;
  const watch = new Set(watchlist);

  // ---- value model: live traded peers ----
  const live = protocols.filter((p) => p.mcap_usd !== null && p.tvl_usd > 0 && p.mcap_usd > 0);
  const lx = live.map((p) => LOG10(p.tvl_usd));
  const ly = live.map((p) => LOG10(p.mcap_usd as number));
  const fit = ols(lx, ly);

  // Leave-one-out and walk-forward validation of the plain model.
  const looPred: number[] = [];
  const looTruth: number[] = [];
  for (let i = 0; i < live.length; i++) {
    const tr = live.map((_, j) => j).filter((j) => j !== i);
    const c = ols(tr.map((j) => lx[j]), tr.map((j) => ly[j]));
    looPred.push(c.intercept + c.slope * lx[i]);
    looTruth.push(ly[i]);
  }
  const loo = missStats(looPred, looTruth);
  const dated = live
    .filter((p) => p.listed_at !== null)
    .sort((a, b) => (a.listed_at as string).localeCompare(b.listed_at as string));
  const half = dated.length >> 1;
  const older = dated.slice(0, half);
  const newer = dated.slice(half);
  const idxOf = new Map(live.map((p, i) => [p.slug, i]));
  const fitHalf = (rows: Protocol[]) => {
    const xs = rows.map((p) => lx[idxOf.get(p.slug) as number]);
    const ys = rows.map((p) => ly[idxOf.get(p.slug) as number]);
    return ols(xs, ys);
  };
  const cAb = fitHalf(older);
  const cBa = fitHalf(newer);
  const wfAb = missStats(
    newer.map((p) => cAb.intercept + cAb.slope * lx[idxOf.get(p.slug) as number]),
    newer.map((p) => ly[idxOf.get(p.slug) as number]),
  );
  const wfBa = missStats(
    older.map((p) => cBa.intercept + cBa.slope * lx[idxOf.get(p.slug) as number]),
    older.map((p) => ly[idxOf.get(p.slug) as number]),
  );

  // ---- odds model: age-only logistic, coding B ----
  const train: { slug: string; ageYears: number; y: number }[] = [];
  for (const p of protocols) {
    const a = ageDays(as_of, p.listed_at);
    if (a === null) continue;
    if (p.mcap_usd !== null) train.push({ slug: p.slug, ageYears: a / 365, y: 1 });
    else if (p.gecko_id === null && p.symbol === null) train.push({ slug: p.slug, ageYears: a / 365, y: 0 });
  }
  const X = train.map((r) => [Math.log(1 + r.ageYears)]);
  const y = train.map((r) => r.y);
  const oddsFit = fitLogit(X, y);
  const folds = train.map((r) => fnv1a(r.slug) % 10);
  const oof = new Array(y.length).fill(0);
  for (let f = 0; f < 10; f++) {
    const te = train.map((_, i) => i).filter((i) => folds[i] === f);
    const tr = train.map((_, i) => i).filter((i) => folds[i] !== f);
    const m = fitLogit(tr.map((i) => X[i]), tr.map((i) => y[i]));
    for (const i of te) oof[i] = sigmoid(m.intercept + m.slope * X[i][0]);
  }
  const baseRate = y.reduce((s, v) => s + v, 0) / y.length;
  const cvBrier = oof.reduce((s, p, i) => s + (p - y[i]) ** 2, 0) / y.length;
  const baseBrier = y.reduce((s, v) => s + (baseRate - v) ** 2, 0) / y.length;
  const auc = aucScore(oof, y);

  // ---- board ----
  const candidates = protocols.filter(isCandidate);
  const datedAges = candidates
    .map((p) => ageDays(as_of, p.listed_at))
    .filter((a): a is number => a !== null)
    .sort((a, b) => a - b);
  const boardMedianAge = datedAges[datedAges.length >> 1];
  const oddsOf = (p: Protocol): number => {
    const a = ageDays(as_of, p.listed_at);
    const ageYears = (a === null ? boardMedianAge : a) / 365;
    return sigmoid(oddsFit.intercept + oddsFit.slope * Math.log(1 + ageYears));
  };
  const multipleOf = (tvl: number): number =>
    Math.max(10 ** (fit.intercept + (fit.slope - 1) * LOG10(tvl)), MULTIPLE_FLOOR);

  const scored = candidates.map((p) => {
    const offList = !watch.has(p.slug) && p.tvl_usd >= floor;
    let launch = p.tvl_usd * multipleOf(p.tvl_usd);
    if (offList) launch *= OFF_LIST_FACTOR;
    const odds = oddsOf(p);
    const ev = launch * odds;
    return { p, launch, odds, ev, offList };
  });
  scored.sort((a, b) => b.ev - a.ev);
  const rows: BoardRow[] = scored.map((s, i) => {
    const { p, launch, odds, ev, offList } = s;
    const a = ageDays(as_of, p.listed_at);
    return {
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      listed_at: p.listed_at,
      rank: i + 1,
      implied_value_usd: Math.round(ev),
      launch_value_usd: Math.round(launch),
      odds: Math.round(odds * 10000) / 10000,
      ev_usd: Math.round(ev),
      age_days: a,
      age_unknown: a === null,
      off_list: offList,
      watchlisted: watch.has(p.slug),
      farm: farmCosting(ev, p.tvl_usd, p.chains[0] ?? 'Ethereum'),
      farm_steps: farmSteps(p),
      p25_usd: Math.round(ev * 10 ** P25_LOG),
      p75_usd: Math.round(ev * 10 ** P75_LOG),
      p10_usd: Math.round(ev * 10 ** P10_LOG),
      p90_usd: Math.round(ev * 10 ** P90_LOG),
      flag: SECURITY_FLAGS[p.slug] ?? null,
    };
  });

  const verdicts = { FARM: 0, MARGINAL: 0, SKIP: 0 };
  for (const r of rows) verdicts[r.farm.verdict]++;
  const tokenNoMcap = protocols.filter(
    (p) => (p.gecko_id !== null || p.symbol !== null) && p.mcap_usd === null,
  ).length;
  return {
    as_of,
    floor_usd: floor,
    board_median_age_days: boardMedianAge,
    value: {
      intercept: fit.intercept,
      slope: fit.slope,
      n: live.length,
      looMeanMiss: loo.mean,
      looMedianMiss: loo.median,
      wfAbMeanMiss: wfAb.mean,
      wfAbMedianMiss: wfAb.median,
      wfBaMeanMiss: wfBa.mean,
      wfBaMedianMiss: wfBa.median,
    },
    odds: {
      intercept: oddsFit.intercept,
      slope: oddsFit.slope,
      n: train.length,
      launched: y.reduce((s, v) => s + v, 0),
      cvBrier,
      baseBrier,
      auc,
    },
    counts: {
      protocols: protocols.length,
      watchlist: watchlist.length,
      board: rows.length,
      live: protocols.filter((p) => p.mcap_usd !== null).length,
      tokenNoMcap,
      excluded: protocols.length - rows.length - protocols.filter((p) => p.mcap_usd !== null).length - tokenNoMcap,
    },
    farmVerdicts: verdicts,
    rows,
  };
}
