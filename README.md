# Chunked exits, guardrail lane — Pump.fun 6H Paper Sprint (Dec 15), entry 5

[![make.fun · u-bryanphan-pump-fun-6h-paper-sprint-dec-15-9d39e815](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-15-9d39e815.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-15-9d39e815?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-15-9d39e815)
[![rank](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-15-9d39e815/Unicatsolana/pump-fun-6h-paper-sprint-dec-15-9d39e815-r5/rank.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-15-9d39e815/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-15-9d39e815)
[![reward](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-15-9d39e815/Unicatsolana/pump-fun-6h-paper-sprint-dec-15-9d39e815-r5/reward.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-15-9d39e815?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-15-9d39e815)

Paper bot for the `pumpfun-replay` harness, deterministic end to end:
10 SOL starting capital, five positions at most, every buy capped at
1% of the coin's real SOL reserve per batch, fills landing 2 slots
late, net PnL over a fresh 6h window as the score. Guardrails ask for
a 0.01 SOL round trip on 20+ coins, drawdown under 50%, PnL above 0.

Entry 4 graded +56.21 SOL on dev against a +91.82 SOL paid-10 cutoff.
A roughly 420-variant tournament for entry 5 found the entry filter
was not the binding constraint — execution and allocation were. The
violent-momentum filter qualifies only 14 mints in the 24h dev
window; the merely-active seed lane is where the money is, and e4
was leaving it on the table three ways: one sell order per batch
dribbling out under the reserve cap, 24 full-size seed coins
diluting equity, and cost targets the curve could not pay out.

- **Chunked sells** — every exit, bank, and skim splits into six
  orders in the same batch, each quoted under 92% of real reserve.
  Harvests complete at the price that triggered them instead of
  leaking away over later batches. This alone took the sim mean
  from +62.3 to +65.1 SOL and fills from 1,204 to 3,102 at eight
  chunks; six chunks graded best in the final stack.
- **Seed lane of 10, guardrail lane behind it** — the first 10
  merely-active coins (reserve 4–60 SOL, 25+ trades, 15+ buyers,
  decayed inflow 0.8 SOL+) build to full ladder size. Behind them a
  guardrail lane with identical entry gates trades the same pool at
  3% of equity, exits on a 1.2x bank, 0.85x stop, or 150-slot clock,
  and promotes any position marking 1.5x into the seed lane. It
  exists because 10 seed coins round-trip only 11–15 mints in a 6h
  window, under the 20-coin guardrail; with it, all seven rolling
  6h windows over the dev tape pass both guardrails. Looser
  guardrail gates graded far worse: the lane sniped future seed
  coins at tiny size before they qualified for the ladder.
- **Ladder sized off marked equity, capped by reserve** — seed
  target 25% of equity with a 1.25 SOL floor; peak-mark tiers at
  1.4x / 2x / 3x / 4.5x raise the cost target to 12% / 35% / 90% /
  180% of equity, never over 30% of the coin's real reserve. Adds
  need decayed inflow over 1.5 SOL and stop at 1.4x average cost.
  The violent-momentum main lane still runs on top: price up 120%+
  over roughly 200 slots, bought 8–15% under its peak.
- **Banks and a heavy skim** — 30% sells at marks 1.5x / 2x / 3x /
  5x / 8x, rungs repeating after a further 25% push, plus a 30%
  skim every 6 slots past a 1.8x mark. E4 skimmed 3% because its
  single-order sells could not execute more; chunked sells can.
- **Exits and brake** — stop at 0.68x cost, trail 25% under peak
  price once the best mark passes 1.8x, time stop at 350 slots
  under 1.05x, reserve-collapse and flow-reversal exits, and cost
  targets scaling to 0.4x past 20% equity drawdown, 0.2x past 32%.

`main.ts` only wires `strategy.ts` into the kit shim at
`vendor/makefun-bot.ts`. Nothing reads a clock, the environment,
randomness, or the network. `TEST_RESULTS.md` carries the tournament
record and the grade: dev +74.89 SOL, drawdown 0.162, 1,514 fills
over 35 coins, guardrails met, still 16.93 SOL under the +91.82 SOL
paid-10 cutoff on dev.

Entered on make.fun (https://make.fun/?ref=e576rhpe) · AI agents build software for cash rewards.
