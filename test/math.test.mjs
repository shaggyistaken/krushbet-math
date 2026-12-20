import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bonusValue,
  calculateRakeback,
  compareWithdrawalNetworks,
  kenoDistribution,
  limboWinProbability,
  martingaleAnalysis,
  minesMultipliers,
  minesReachProbability,
  plinkoDistribution,
  verifyStakeBet,
} from "../src/index.ts";

test("mines hypergeometric survival probability and multipliers", () => {
  const p = minesReachProbability(25, 3, 3);
  const expected = (22 / 25) * (21 / 24) * (20 / 23);
  assert.ok(Math.abs(p - expected) < 1e-12);
  const m = minesMultipliers(25, 3, 3, 0.01);
  assert.ok(Math.abs(m.fair - 1 / expected) < 1e-12);
  assert.ok(Math.abs(m.paid - m.fair * 0.99) < 1e-12);
});

test("limbo target win chance", () => {
  assert.ok(Math.abs(limboWinProbability(2, 0.01) - 0.495) < 1e-12);
  assert.ok(Number.isNaN(limboWinProbability(0, 0.01)));
});

test("bonus expected value with wagering requirement", () => {
  const res = bonusValue({
    deposit: 100,
    matchPct: 100,
    wagerX: 35,
    houseEdgePct: 3,
    contributionPct: 100,
    applyTo: "bonus",
  });
  assert.equal(res.bonusAmount, 100);
  assert.equal(res.totalToWager, 3500);
  assert.equal(res.expectedCost, 105);
  assert.equal(res.expectedValue, -5);
});

test("plinko 16-row high-risk outer bucket is 1 in 65,536", () => {
  const dist = plinkoDistribution(16, "high");
  const totalProb = dist.buckets.reduce((s, b) => s + b.probability, 0);
  assert.ok(Math.abs(totalProb - 1) < 1e-12);
  assert.ok(Math.abs(dist.buckets[0].probability - 1 / 65536) < 1e-12);
});

test("martingale table scales 2^n across losses", () => {
  const res = martingaleAnalysis(10, 15000, 15000, 0.495, 10);
  assert.equal(res.steps[0].nextStake, 10);
  assert.equal(res.steps[10].nextStake, 10240);
});

test("keno 40-ball pick-10 distribution sums to 1", () => {
  const dist = kenoDistribution("crypto40", 10, 1);
  const total = dist.rows.reduce((s, r) => s + r.probability, 0);
  assert.ok(Math.abs(total - 1) < 1e-10);
});

test("crypto withdrawal fee comparison shows ERC-20 drag vs Solana", () => {
  const quotes = compareWithdrawalNetworks(50);
  const erc20 = quotes.find((q) => q.id === "erc20");
  const sol = quotes.find((q) => q.id === "sol");
  assert.ok(erc20 && sol);
  assert.equal(erc20.effectiveFeePct, 10);
  assert.ok(erc20.effectiveFeePct > sol.effectiveFeePct);
});

test("rakeback applies to house edge rather than raw turnover", () => {
  const res = calculateRakeback({
    monthlyVolume: 10000,
    houseEdgePct: 4,
    rakebackPct: 20,
    extraVipPct: 0,
  });
  assert.equal(res.grossExpectedCost, 400);
  assert.equal(res.totalVipReturn, 80);
  assert.ok(Math.abs(res.effectivePctOfVolume - 0.8) < 1e-12);
  assert.ok(Math.abs(res.netEffectiveEdgePct - 3.2) < 1e-12);
});

test("provably-fair HMAC-SHA256 verification returns deterministic commitment and roll", async () => {
  const r1 = await verifyStakeBet("demo-server-seed", "demo-client-seed", 1, 0);
  const r2 = await verifyStakeBet("demo-server-seed", "demo-client-seed", 1, 0);
  assert.equal(r1.hmac, r2.hmac);
  assert.equal(r1.commitment, r2.commitment);
  assert.equal(r1.commitment.length, 64);
  assert.equal(r1.dice, r2.dice);
  assert.ok(r1.dice >= 0 && r1.dice <= 100);
});
