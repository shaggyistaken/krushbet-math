/**
 * Pure maths behind the calculators in app/tools. Kept free of React and of
 * path aliases so `node --test tests/` can import it directly (Node strips the
 * types), and each tool and its unit tests use the same functions.
 */

/** Probability of revealing `revealed` safe tiles in a row on a Mines grid. */
export function minesReachProbability(total: number, mines: number, revealed: number): number {
  const safe = total - mines;
  if (revealed > safe) return 0; // impossible: more safe picks than safe tiles
  let p = 1;
  for (let k = 0; k < revealed; k++) {
    p *= (safe - k) / (total - k);
    if (p === 0) break;
  }
  return p;
}

/** Mines multipliers: fair = 1/P, paid = fair × (1 − edge). */
export function minesMultipliers(total: number, mines: number, revealed: number, edge: number) {
  const prob = minesReachProbability(total, mines, revealed);
  const fair = prob > 0 ? 1 / prob : Infinity;
  return { prob, fair, paid: fair * (1 - edge) };
}

/** Limbo / crash cash-out win chance at target multiplier M: (1 − edge) / M. */
export function limboWinProbability(M: number, edge: number): number {
  if (M <= 0) return NaN;
  return (1 - edge) / M;
}

export type BonusInputs = {
  deposit: number;
  matchPct: number;
  wagerX: number;
  houseEdgePct: number;
  contributionPct: number;
  applyTo: "bonus" | "deposit+bonus";
  /**
   * The offer's bonus ceiling ("100% up to 500"). Omitted or undefined means no
   * cap. A 100% match on a 1,000 deposit capped at 500 credits 500, not 1,000.
   */
  maxBonus?: number;
};

/**
 * Bonus value: a simplified expected value of accepting a matched bonus.
 *
 *   bonus          = min(deposit × match%, maxBonus)
 *   wagering base  = bonus, or deposit + bonus, as the terms say
 *   turnover       = base × multiple ÷ game contribution
 *   expected cost  = turnover × house edge
 *   value          = bonus − expected cost
 *
 * It is a long-run average over many identical attempts, assuming the whole
 * requirement is completed. It is not a prediction of any one session and it
 * ignores the chance of losing the balance first, withdrawal caps, expiry,
 * max-bet rules and excluded games.
 */
export function bonusValue({ deposit, matchPct, wagerX, houseEdgePct, contributionPct, applyTo, maxBonus }: BonusInputs) {
  const uncapped = (deposit * matchPct) / 100;
  const bonusAmount = maxBonus === undefined ? uncapped : Math.min(uncapped, maxBonus);
  const totalBalance = deposit + bonusAmount;
  const wagerBase = applyTo === "bonus" ? bonusAmount : totalBalance;
  const totalToWager = (wagerBase * wagerX) / (contributionPct / 100);
  const expectedCost = totalToWager * (houseEdgePct / 100);
  const expectedValue = bonusAmount - expectedCost;
  return { bonusAmount, totalBalance, totalToWager, expectedCost, expectedValue, capped: bonusAmount < uncapped };
}

/** Raw text from the calculator's fields. `maxBonus` may be blank (no cap). */
export type BonusFormValues = {
  deposit: string;
  matchPct: string;
  wagerX: string;
  houseEdgePct: string;
  contributionPct: string;
  maxBonus: string;
  applyTo: "bonus" | "deposit+bonus";
};

/** Above this the arithmetic is no longer meaningful for a casino bonus. */
const MAX_AMOUNT = 1e12;

/**
 * Parse and check the calculator's fields. Returns the inputs, or the first
 * problem in plain language. Shared by the calculator and its tests.
 */
export function parseBonusForm(v: BonusFormValues): { inputs: BonusInputs } | { error: string } {
  const required = [v.deposit, v.matchPct, v.wagerX, v.houseEdgePct, v.contributionPct];
  if (required.some((value) => !value.trim())) return { error: "Enter a number in every field. Max bonus can be left blank." };
  const [deposit, matchPct, wagerX, houseEdgePct, contributionPct] = required.map(Number);
  const maxBonus = v.maxBonus.trim() ? Number(v.maxBonus) : undefined;
  if (![deposit, matchPct, wagerX, houseEdgePct, contributionPct].every(Number.isFinite) || (maxBonus !== undefined && !Number.isFinite(maxBonus))) {
    return { error: "Enter a finite number in every field." };
  }
  if (deposit < 0 || matchPct < 0 || wagerX < 0 || (maxBonus !== undefined && maxBonus < 0)) {
    return { error: "Deposit, match, wagering requirement and max bonus cannot be negative." };
  }
  if (houseEdgePct < 0 || houseEdgePct > 100) return { error: "House edge must be between 0% and 100%." };
  if (contributionPct <= 0 || contributionPct > 100) {
    return { error: "Game contribution must be greater than 0% and at most 100%. A 0% game cannot clear this requirement." };
  }
  if ([deposit, matchPct, wagerX, maxBonus ?? 0].some((n) => n > MAX_AMOUNT)) {
    return { error: "These inputs are too large to calculate. Enter smaller values." };
  }
  if (v.applyTo !== "bonus" && v.applyTo !== "deposit+bonus") return { error: "Choose what the wagering applies to." };
  return { inputs: { deposit, matchPct, wagerX, houseEdgePct, contributionPct, applyTo: v.applyTo, maxBonus } };
}

/** Small deterministic PRNG so server and client renders of the simulator agree. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type CrashSummary = {
  expectedCost: number;
  meanFinal: number;
  median: number;
  p10: number;
  p90: number;
  profitShare: number;
  bustShare: number;
};

export const CRASH_SESSIONS = 2000;

/** Monte-Carlo of flat-bet sessions cashing out at M every round. */
export function simulateCrash(
  bankroll: number,
  bet: number,
  M: number,
  rounds: number,
  edge: number,
  sessions = CRASH_SESSIONS,
): CrashSummary {
  const winProb = (1 - edge) / M;
  // Repeated float additions drift (0.3 - 0.1 - 0.1 is 0.0999…), which would
  // end a session one round early; treat anything within this of the bet as
  // affordable.
  const tolerance = bet * 1e-9;
  const minBalance = bet - tolerance;
  const rand = mulberry32(0x6b72757368); // "krush"
  const finals = new Float64Array(sessions);
  let busts = 0;
  let profits = 0;
  let total = 0;

  for (let s = 0; s < sessions; s++) {
    let balance = bankroll;
    for (let r = 0; r < rounds; r++) {
      if (balance < minBalance) break;
      balance += rand() < winProb ? bet * (M - 1) : -bet;
    }
    // Counted after the loop so a balance lost on the final round still counts.
    if (balance < minBalance) busts++;
    if (Math.abs(balance) <= tolerance) balance = 0;
    finals[s] = balance;
    total += balance;
    if (balance - bankroll > tolerance) profits++;
  }

  finals.sort();
  const at = (q: number) => finals[Math.min(sessions - 1, Math.floor(q * sessions))];

  return {
    expectedCost: bet * rounds * edge,
    meanFinal: total / sessions,
    median: at(0.5),
    p10: at(0.1),
    p90: at(0.9),
    profitShare: profits / sessions,
    bustShare: busts / sessions,
  };
}

export type PlinkoRisk = "low" | "medium" | "high";

export type PlinkoBucket = {
  index: number;
  probability: number;
  oneIn: number;
  multiplier: number;
};

/** Standard 1%-edge crypto Plinko payout tables (symmetric; half-tables mirrored). */
const PLINKO_HALF_TABLES: Record<PlinkoRisk, Record<number, number[]>> = {
  low: {
    8: [5.6, 2.1, 1.1, 1, 0.5],
    10: [8.9, 3, 1.4, 1.1, 1, 0.5],
    12: [10, 3, 1.6, 1.4, 1.1, 1, 0.5],
    14: [7.1, 4, 1.9, 1.4, 1.3, 1.1, 1, 0.5],
    16: [16, 9, 2, 1.4, 1.4, 1.2, 1.1, 1, 0.5],
  },
  medium: {
    8: [13, 3, 1.3, 0.7, 0.4],
    10: [22, 5, 2, 1.4, 0.6, 0.4],
    12: [33, 11, 4, 2, 1.1, 0.6, 0.3],
    14: [58, 15, 7, 4, 1.9, 1, 0.5, 0.2],
    16: [110, 41, 10, 5, 3, 1.5, 1, 0.5, 0.3],
  },
  high: {
    8: [29, 4, 1.5, 0.3, 0.2],
    10: [76, 10, 3, 0.9, 0.3, 0.2],
    12: [170, 24, 8.1, 2, 0.7, 0.2, 0.2],
    14: [420, 56, 18, 5, 1.9, 0.3, 0.2, 0.2],
    16: [1000, 130, 26, 9, 4, 2, 0.2, 0.2, 0.2],
  },
};

function binomCoeff(n: number, k: number): number {
  const m = Math.min(k, n - k);
  let res = 1;
  for (let i = 1; i <= m; i++) {
    res = (res * (n - m + i)) / i;
  }
  return res;
}

/** Exact binomial probability & multiplier table for a Plinko board (even rows 8..16). */
export function plinkoDistribution(rows: number, risk: PlinkoRisk) {
  const safeRows = [8, 10, 12, 14, 16].includes(rows) ? rows : 16;
  const half = PLINKO_HALF_TABLES[risk][safeRows];
  const fullMults = [...half, ...half.slice(0, -1).reverse()];
  const totalPaths = 2 ** safeRows;
  const buckets: PlinkoBucket[] = fullMults.map((multiplier, index) => {
    const probability = binomCoeff(safeRows, index) / totalPaths;
    return {
      index,
      probability,
      oneIn: probability > 0 ? 1 / probability : Infinity,
      multiplier,
    };
  });
  const mid = safeRows / 2;
  const centerThreeProb =
    buckets[mid - 1].probability + buckets[mid].probability + buckets[mid + 1].probability;
  const edgeBothProb = buckets[0].probability + buckets[buckets.length - 1].probability;
  const expectedReturn = buckets.reduce((sum, b) => sum + b.probability * b.multiplier, 0);
  const subOneProb = buckets.filter((b) => b.multiplier < 1).reduce((s, b) => s + b.probability, 0);

  return {
    rows: safeRows,
    risk,
    totalPaths,
    topMultiplier: buckets[0].multiplier,
    singleEdgeOneIn: totalPaths,
    eitherEdgeProb: edgeBothProb,
    centerThreeProb,
    subOneProb,
    expectedReturn,
    buckets,
  };
}

export type MartingaleStep = {
  lossStreak: number;
  nextStake: number;
  cumulativeRisked: number;
  streakProb: number;
  affordable: boolean;
};

/** Exact Martingale doubling progression and bust probability over a session. */
export function martingaleAnalysis(
  baseBet: number,
  bankroll: number,
  maxBet: number,
  winProb: number,
  cycles: number,
) {
  const lossProb = Math.max(0, Math.min(1, 1 - winProb));
  const steps: MartingaleStep[] = [];
  let cumulative = 0;
  let survivingSteps = 0;

  for (let n = 1; n <= 16; n++) {
    const stake = baseBet * 2 ** (n - 1);
    cumulative += stake;
    const affordable = cumulative <= bankroll + 1e-9 && stake <= maxBet + 1e-9;
    if (affordable) survivingSteps = n;
    steps.push({
      lossStreak: n,
      nextStake: stake,
      cumulativeRisked: cumulative,
      streakProb: lossProb ** n,
      affordable,
    });
  }

  // Bust occurs when you lose `survivingSteps` times in a row (cannot place step survivingSteps+1).
  const cycleBustProb = survivingSteps > 0 ? lossProb ** survivingSteps : 1;
  const sessionBustProb = 1 - (1 - cycleBustProb) ** Math.max(1, cycles);
  const nextUnfundedStake = baseBet * 2 ** survivingSteps;
  const edge = Math.max(0, 1 - 2 * winProb);

  return {
    survivingSteps,
    cycleBustProb,
    sessionBustProb,
    nextUnfundedStake,
    edge,
    steps,
  };
}

export type KenoVariant = "crypto40" | "classic80";

export type KenoHitRow = {
  hits: number;
  probability: number;
  oneIn: number;
  fairMultiplier: number;
  paidMultiplier: number;
};

/** Exact hypergeometric probability distribution for 40-ball crypto Keno or 80-ball classic Keno. */
export function kenoDistribution(variant: KenoVariant, picks: number, houseEdgePct = 1) {
  const totalBalls = variant === "crypto40" ? 40 : 80;
  const drawnBalls = variant === "crypto40" ? 10 : 20;
  const safePicks = Math.max(1, Math.min(10, Math.round(picks)));
  const edge = Math.max(0, Math.min(25, houseEdgePct)) / 100;
  const denom = binomCoeff(totalBalls, drawnBalls);

  const rows: KenoHitRow[] = [];
  for (let hits = 0; hits <= safePicks; hits++) {
    const misses = drawnBalls - hits;
    const probability =
      misses >= 0 && misses <= totalBalls - safePicks
        ? (binomCoeff(safePicks, hits) * binomCoeff(totalBalls - safePicks, misses)) / denom
        : 0;
    const oneIn = probability > 0 ? 1 / probability : Infinity;
    const fairMultiplier = probability > 0 ? 1 / probability : 0;
    const paidMultiplier = fairMultiplier * (1 - edge);
    rows.push({ hits, probability, oneIn, fairMultiplier, paidMultiplier });
  }

  const jackpotRow = rows[safePicks];
  const zeroHitProb = rows[0].probability;
  const atLeastHalfProb = rows
    .filter((r) => r.hits >= Math.ceil(safePicks / 2))
    .reduce((sum, r) => sum + r.probability, 0);
  const expectedHits = (safePicks * drawnBalls) / totalBalls;

  return {
    variant,
    totalBalls,
    drawnBalls,
    picks: safePicks,
    houseEdgePct: edge * 100,
    expectedHits,
    zeroHitProb,
    atLeastHalfProb,
    jackpotProb: jackpotRow.probability,
    jackpotOneIn: jackpotRow.oneIn,
    rows,
  };
}

export type WithdrawalNetworkQuote = {
  id: string;
  name: string;
  ticker: string;
  typicalFeeUsd: number;
  congestionFeeUsd: number;
  confirmationLabel: string;
  effectiveFeePct: number;
  netReceivedUsd: number;
  congestionFeePct: number;
  verdict: "best" | "good" | "caution" | "avoid";
};

const WITHDRAWAL_RAILS = [
  { id: "sol", name: "Solana", ticker: "SOL / USDC", typicalFeeUsd: 0.05, congestionFeeUsd: 0.15, confirmationLabel: "~15 sec" },
  { id: "ltc", name: "Litecoin", ticker: "LTC", typicalFeeUsd: 0.1, congestionFeeUsd: 0.25, confirmationLabel: "~5 min" },
  { id: "arb", name: "Arbitrum / Polygon", ticker: "USDT / USDC", typicalFeeUsd: 0.2, congestionFeeUsd: 0.6, confirmationLabel: "~1 min" },
  { id: "trc20", name: "TRON (TRC-20)", ticker: "USDT", typicalFeeUsd: 1.0, congestionFeeUsd: 2.0, confirmationLabel: "~1 min" },
  { id: "btc", name: "Bitcoin (On-Chain)", ticker: "BTC", typicalFeeUsd: 3.5, congestionFeeUsd: 15.0, confirmationLabel: "15–40 min" },
  { id: "erc20", name: "Ethereum (ERC-20)", ticker: "USDT / ETH", typicalFeeUsd: 5.0, congestionFeeUsd: 18.0, confirmationLabel: "3–6 min" },
] as const;

/** Compare effective crypto casino withdrawal fee drag across major settlement rails. */
export function compareWithdrawalNetworks(amountUsd: number): WithdrawalNetworkQuote[] {
  const safeAmount = Math.max(1, amountUsd);
  return WITHDRAWAL_RAILS.map((rail) => {
    const effectiveFeePct = Math.min(100, (rail.typicalFeeUsd / safeAmount) * 100);
    const congestionFeePct = Math.min(100, (rail.congestionFeeUsd / safeAmount) * 100);
    const netReceivedUsd = Math.max(0, safeAmount - rail.typicalFeeUsd);
    const verdict: WithdrawalNetworkQuote["verdict"] =
      effectiveFeePct <= 0.35
        ? "best"
        : effectiveFeePct <= 1.5
          ? "good"
          : effectiveFeePct <= 5
            ? "caution"
            : "avoid";
    return {
      ...rail,
      effectiveFeePct,
      netReceivedUsd,
      congestionFeePct,
      verdict,
    };
  });
}
