/**
 * VIP Rakeback & Effective House-Edge Math Engine
 *
 * Rakeback multiplies the game's house edge — NOT raw turnover:
 *   grossExpectedCost   = volume * (houseEdgePct / 100)
 *   instantRakeback     = grossExpectedCost * (rakebackPct / 100)
 *   extraVipReturn      = grossExpectedCost * (extraVipPct / 100)
 *   totalVipReturn      = instantRakeback + extraVipReturn
 *   effectiveRateOfVol  = (totalVipReturn / volume) * 100
 *   netEffectiveEdgePct = houseEdgePct * (1 - totalRebateShare)
 */

export interface RakebackInput {
  monthlyVolume: number;
  houseEdgePct: number;
  rakebackPct: number;
  extraVipPct?: number; // weekly + monthly VIP reload/level-up rebate share of edge
}

export interface RakebackTierRow {
  rakebackPct: number;
  effectivePctOfVolume: number;
  monthlyReturn: number;
  annualReturn: number;
  netEdgePct: number;
}

export interface RakebackResult {
  monthlyVolume: number;
  houseEdgePct: number;
  rakebackPct: number;
  extraVipPct: number;
  grossExpectedCost: number;
  instantRakeback: number;
  extraVipReturn: number;
  totalVipReturn: number;
  netExpectedCost: number;
  effectivePctOfVolume: number;
  returnPer1000Volume: number;
  netEffectiveEdgePct: number;
  annualVipReturn: number;
  tiers: RakebackTierRow[];
}

const COMPARE_TIERS = [5, 10, 15, 20, 25] as const;

export function calculateRakeback(input: RakebackInput): RakebackResult {
  const monthlyVolume = Math.max(0, Number.isFinite(input.monthlyVolume) ? input.monthlyVolume : 0);
  const houseEdgePct = Math.max(0, Math.min(25, Number.isFinite(input.houseEdgePct) ? input.houseEdgePct : 0));
  const rakebackPct = Math.max(0, Math.min(100, Number.isFinite(input.rakebackPct) ? input.rakebackPct : 0));
  const extraVipPct = Math.max(0, Math.min(100 - rakebackPct, Number.isFinite(input.extraVipPct ?? 0) ? (input.extraVipPct ?? 0) : 0));

  const edgeFrac = houseEdgePct / 100;
  const grossExpectedCost = monthlyVolume * edgeFrac;
  const instantRakeback = grossExpectedCost * (rakebackPct / 100);
  const extraVipReturn = grossExpectedCost * (extraVipPct / 100);
  const totalVipReturn = instantRakeback + extraVipReturn;
  const netExpectedCost = Math.max(0, grossExpectedCost - totalVipReturn);
  const totalRebateFrac = (rakebackPct + extraVipPct) / 100;
  const effectivePctOfVolume = edgeFrac * totalRebateFrac * 100;
  const returnPer1000Volume = 1000 * edgeFrac * totalRebateFrac;
  const netEffectiveEdgePct = houseEdgePct * (1 - totalRebateFrac);
  const annualVipReturn = totalVipReturn * 12;

  const tiers: RakebackTierRow[] = COMPARE_TIERS.map((pct) => {
    const frac = pct / 100;
    const monthlyReturn = grossExpectedCost * frac;
    return {
      rakebackPct: pct,
      effectivePctOfVolume: edgeFrac * frac * 100,
      monthlyReturn,
      annualReturn: monthlyReturn * 12,
      netEdgePct: houseEdgePct * (1 - frac),
    };
  });

  return {
    monthlyVolume,
    houseEdgePct,
    rakebackPct,
    extraVipPct,
    grossExpectedCost,
    instantRakeback,
    extraVipReturn,
    totalVipReturn,
    netExpectedCost,
    effectivePctOfVolume,
    returnPer1000Volume,
    netEffectiveEdgePct,
    annualVipReturn,
    tiers,
  };
}
