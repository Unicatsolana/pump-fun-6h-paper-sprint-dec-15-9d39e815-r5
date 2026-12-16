// Pump.fun 6H Paper Sprint (Dec 15), entry e5.
//
// Wiring only. All trading decisions live in strategy.ts; this file
// hands the strategy to the kit SDK shim in vendor/makefun-bot.ts
// and does nothing else. Keeping main.ts this thin is deliberate:
// the harness replays batches through the shim, and any logic here
// would sit outside the strategy the tournament actually graded.
//
// Harness terms this bot was built against:
//   - 10 SOL of paper capital at the start of the window.
//   - At most 5 open positions at once.
//   - Each buy is capped at 1% of the coin's real SOL reserve per
//     batch, so a seed target is reached tranche by tranche over
//     many batches, never in one order.
//   - 2-slot fill latency: an order placed on this batch fills
//     against a later curve state, which is why strategy.ts sizes
//     sells under the real reserve instead of trusting the quote
//     at decision time.
//   - Scored on net PnL over a fresh 6h final window, with
//     guardrails of at least 20 round-tripped coins and max
//     drawdown at most 50%.
//
// DEFAULT_PARAMS is the e5 tournament point. Entry e4 graded
// +56.21 SOL dev against a +91.82 SOL paid-10 cutoff; roughly
// 420 further variants found the binding constraints were not
// the entry filter but execution and allocation: sells chunk
// into six orders per batch so exits complete under the reserve
// cap instead of dribbling out, the full-size seed lane shrinks
// from 24 coins to 10, a tiny guardrail lane with identical
// entry gates covers the 20-coin round-trip guardrail and
// promotes its runners, cost targets cap at 30% of real
// reserve, and the skim rises to 30% now that chunked sells can
// execute it. Dev grade-local: +74.89 SOL net, max drawdown
// 0.162, 1,514 fills over 35 coins, ex-top3 +35.02 SOL. Still
// 16.93 SOL under the paid-10 cutoff on dev; the final window
// is fresh and owes this bot nothing.
//
// No clock, environment, randomness, or network reads anywhere in
// the entry. The same batch sequence always produces the same
// orders, which is what makes the grade-local result reproducible
// byte for byte on regrade.

import { runBot } from './vendor/makefun-bot.ts';
import { createStrategy, DEFAULT_PARAMS } from './strategy.ts';

await runBot({ onBatch: createStrategy(DEFAULT_PARAMS) });
