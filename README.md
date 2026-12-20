# krushbet-math

Zero-dependency TypeScript probability, expected-value, crypto withdrawal fee drag, and **provably-fair HMAC-SHA256** verification library powering the open calculators on [krushbet.com](https://krushbet.com/tools/).

Runs natively in **Node.js 22+** (type-stripping built in) and modern browsers via the standard Web Crypto API — zero runtime dependencies, zero tracking.

## Quick Start

```bash
node --test
```

```ts
import {
  minesMultipliers,
  bonusValue,
  plinkoDistribution,
  calculateRakeback,
  compareWithdrawalNetworks,
  verifyStakeBet,
} from "./src/index.ts";

// Exact hypergeometric Mines odds (25 tiles, 3 mines, 3 safe picks, 1% edge)
const mines = minesMultipliers(25, 3, 3, 0.01);

// Expected value of a 100% match with 35x bonus-only wagering at 3% edge
const bonus = bonusValue({
  deposit: 100,
  matchPct: 100,
  wagerX: 35,
  houseEdgePct: 3,
  contributionPct: 100,
  applyTo: "bonus",
});

// 16-row high-risk Plinko binomial distribution (outer edge = 1 in 65,536)
const plinko = plinkoDistribution(16, "high");

// VIP rakeback applies to house edge, not raw turnover
const rakeback = calculateRakeback({
  monthlyVolume: 10_000,
  houseEdgePct: 4,
  rakebackPct: 20,
});

// Real fee drag on a $50 cashout across 6 crypto rails
const fees = compareWithdrawalNetworks(50);

// Stake-style provably-fair HMAC-SHA256 verification
const bet = await verifyStakeBet("server-seed", "client-seed", 1, 0);
```

## Core Formulas

| Module | Formula |
| --- | --- |
| **Mines** | `P(k safe) = ∏ (safe − i) / (total − i)`, paid multiplier `= (1 / P) × (1 − edge)` |
| **Limbo / Crash** | `P(win at M) = (1 − edge) / M` |
| **Bonus EV** | `EV = min(deposit × match%, maxBonus) − (base × wagerX / contribution) × edge` |
| **VIP Rakeback** | `return = volume × edge × rakebackShare` |
| **Provably Fair** | `HMAC_SHA256(serverSeed, "clientSeed:nonce:cursor") → 4-byte float → outcome` |

## Live Browser Calculators (Free, Zero Tracking)

| Calculator | Link |
| --- | --- |
| Bonus EV Calculator | [krushbet.com/tools/bonus-calculator/](https://krushbet.com/tools/bonus-calculator/) |
| Mines Odds Calculator | [krushbet.com/tools/mines-calculator/](https://krushbet.com/tools/mines-calculator/) |
| Limbo Probability Calculator | [krushbet.com/tools/limbo-calculator/](https://krushbet.com/tools/limbo-calculator/) |
| Crash Monte-Carlo Simulator (2,000 runs) | [krushbet.com/tools/crash-simulator/](https://krushbet.com/tools/crash-simulator/) |
| Plinko 16-Row Binomial Calculator | [krushbet.com/tools/plinko-calculator/](https://krushbet.com/tools/plinko-calculator/) |
| Martingale Ruin Calculator | [krushbet.com/tools/martingale-calculator/](https://krushbet.com/tools/martingale-calculator/) |
| Keno 40/80-Ball Odds Calculator | [krushbet.com/tools/keno-calculator/](https://krushbet.com/tools/keno-calculator/) |
| Crypto Withdrawal Fee Calculator (6 chains) | [krushbet.com/tools/crypto-fee-calculator/](https://krushbet.com/tools/crypto-fee-calculator/) |
| VIP Rakeback Calculator | [krushbet.com/tools/rakeback-calculator/](https://krushbet.com/tools/rakeback-calculator/) |
| Provably-Fair SHA-256 Verifier | [krushbet.com/tools/provably-fair-verifier/](https://krushbet.com/tools/provably-fair-verifier/) |

## Free Embeddable Widgets

Publishers, blogs, and newsletters can embed **7 free attributed iframe calculators** directly from [krushbet.com/widgets/](https://krushbet.com/widgets/).

## Open Primary-Source Datasets (CC BY 4.0)

Downloadable **CSV & JSON** research snapshots licensed under CC BY 4.0:

- **Crypto Casino Withdrawal Fees by Network (USDT & ETH):** [krushbet.com/research/crypto-casino-withdrawal-fees/](https://krushbet.com/research/crypto-casino-withdrawal-fees/)
- **Payment Networks & USDT Rails Audit:** [krushbet.com/research/crypto-casino-payment-networks/](https://krushbet.com/research/crypto-casino-payment-networks/)
- **Licence Register Check (Curaçao CGA & Anjouan):** [krushbet.com/research/crypto-casino-licence-register-check/](https://krushbet.com/research/crypto-casino-licence-register-check/)

## License

MIT — Copyright (c) 2026 [KrushBet](https://krushbet.com). Educational math tools only. 18+.
