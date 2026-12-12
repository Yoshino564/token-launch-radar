# Token Radar — method

Snapshot: DefiLlama protocols, fetched 2026-11-14. 758 protocols at or above
$5M TVL; watchlist 40 (TVL at or above the $50M floor, no token recorded, not
a wrapped, staked or bridged product). The board ranks 197 launch candidates:
the 40 watchlist protocols, 138 early ones below the floor, and 19 off-list
ones at or above the floor priced at half with an explicit flag.

## 1. Value — what a launch would be worth

log10(market cap) = 3.0247 + 0.5223 x log10(TVL), fitted by OLS on the 128
live traded peers (a token with a market cap, TVL above zero). In-sample
R-squared 0.194. The fitted multiple falls as TVL rises: a $100M protocol
prices near 0.29x TVL, a $1B one near 0.10x, a $2.76B one near 0.065x. A
0.03 floor on the multiple guards the largest protocols; it binds on zero
board rows (smallest fitted board multiple is 0.033).

Held-out miss (10^MAE in log10, lower is better): leave-one-out x4.93 mean /
x3.40 median; walk-forward old-to-new x4.77 / x3.01; walk-forward new-to-old
x4.25 / x3.74. The fitted model beats a flat median-multiple baseline
(x6.09 / x6.28 / x4.64) and a shuffled-cap placebo on all three tests. The
miss is large in absolute terms — a typical error is a factor of four — and
the size curve is not stable over time: fitting each walk-forward half
separately gives slope 0.563 (older half) against 0.309 (newer half), and
walk-forward old-to-new R-squared is 0.017. The numbers above are the
honest ones; no variant tested here reaches a x2-3 mean miss.

## 2. What was tested and dropped

Seven-day growth was tested and dropped: it worsened held-out miss. Adding
growth to the value model moved leave-one-out miss from x4.93 to x5.08 mean
and x3.40 to x3.76 median; shrunk and capped growth variants all still lost
leave-one-out mean. Age as a value term was also dropped: it blew walk-forward
new-to-old miss up to x7.91. Category adjustments (shrunk and fitted) and the
chain count were dropped the same way — each won at most one held-out test
and lost the others. All three figures the brief names (TVL, seven-day
growth, age without a token) were tested as value terms; only TVL survives.
Growth is still shown on every row, and age drives the odds model below.

The tested value families were growth in percentage points and log1p form;
age in ln(1 + age) and log10(age) forms; growth plus age; category effects
shrunk toward zero and fitted freely; log chain count; category plus chains;
peer-set exclusions and dated-only fitting; L1 median regression; a piecewise
TVL curve; Huber robust fitting; and winsorized market caps. The tested odds
additions were TVL, growth, chain count, category, age squared, age bands,
and ridge-regularized combinations of those terms. None passed the keep-rule
against the plain value model and age-only odds model, so the display does not
claim an exact variant count that the method text cannot itemize one-for-one.

## 3. Odds — will it launch a token

logit(p) = -3.45 + 2.23 x ln(1 + age in years), an age-only logistic fitted on
424 dated protocols, excluding the 221 that carry a token record but no market
cap (coding B: 106 launched, base rate 25.0%). 10-fold cross-validated Brier
0.1582 against a base-rate Brier of 0.1875 (+15.6%); out-of-fold AUC 0.7421.
Growth, TVL, chain count and category add nothing beyond age on either
metric, and the category term hurts out of sample in every coding. Board
odds run 0.031 to 0.639, median 0.150. Seven board rows have no listed date;
they are scored at the board median age, 423 days (odds 0.1505), and flagged
age-unknown. The odds range is narrower than a naive reading expects because
even protocols older than three years launch only 58.5% of the time.

## 4. Rank and farm

Rank is by expected value: launch value x odds. Off-list rows (off the
watchlist at or above the $50M floor — a large pre-token protocol the
watchlist rule did not keep) are priced at half and flagged; the other 138
non-watchlist rows are early names below the floor, priced in full. Board
totals: launch value $2,053.0M, expected value $372.8M.

Farm costing, per row, on a $5,000 deposit over 12 weeks: expected drop =
10% of expected value x (deposit / TVL); fees = 6 transactions x gas on the
first chain (Ethereum $7.00, Bitcoin $3.50, other chains $0.50) + $5;
opportunity cost = 4% a year = $46.15; active time 2.0 hours. Verdicts:
FARM at $20/hour or better, MARGINAL $0-20/hour, SKIP below $0/hour. The
board counts 8 FARM, 14 MARGINAL, 175 SKIP. The best farm is $60.58/hour;
farming the top-20 expected-value rows is a loss (19 SKIP, 1 MARGINAL) —
a $5,000 deposit is a negligible share of a $200M-2.8B pool.

## 5. Ranges — honest and wide

The implied value carries a P25-P75 range from the walk-forward held-out
residuals (-0.514 / +0.511 in log10). Coverage of held-out truths: 49.5%
for P25-P75 (nominal 50%), 78.9% for P10-P90 (nominal 80%). The bands are
calibrated — and wide: P25-P75 spans x10.6, P10-P90 spans x98.9. A narrow
range for this model would be a lie.

## 6. Caveats

One row carries a security flag (k3-capital, sBOLD drain reported — verify
before farming). "Records no token" means DefiLlama records no token, never
that the protocol has none. Implied values are this entry's own claim, never
make.fun's. The program fits both models from the snapshot at run time; no
board number comes from a hardcoded list of names.
