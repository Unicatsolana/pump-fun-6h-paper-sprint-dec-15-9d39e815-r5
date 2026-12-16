# Test results — entry 5 (e5)

Cutoff being fought: live dev leaderboard, paid 10, rank 10 cutoff
**+91.82 SOL** (967 fills, 40 mints), rank 1 +318.15 SOL (4,748
fills, 158 mints), rank 21 +46.15 SOL. Entry 4 graded +56.21 SOL
dev, 35.61 SOL under the cutoff, predicted rank 15–21. The final is
a fresh 6h window; dev is a 24h window (128,058 events). Guardrails:
round trip ≥0.01 SOL in ≥20 coins, max drawdown ≤50%, PnL > 0 for a
prize. Lesson carried in from the Pump Replay final (lost, gap
−106.2 SOL): the cutoff there filled 1,669 orders over 109 mints at
16.2% drawdown and the winner filled 4,519 — few fills is a losing
shape, and e4's 1,103 fills / 37 mints / 36.5% drawdown was that
shape.

Method: variant tournament on the Dec 15 kit with the pilot local
engine port (`baselines/pilot/momentum/tools/sim.ts`, the same
evaluator e4 used), scored as full-window mean over 4 failed-tx keys
(8 for finalists), plus ex-top3, four 6h quarter sub-windows, and
seven rolling 6h windows (3h step) as final-window proxies with
guardrail pass counts. Finalists verified with the kit's official
`grade-local --driver process`. Sim baseline reproduced e4 at mean
+62.31 (e4 reported +63.52; quarter 1 matched exactly at +10.93).
Roughly 520 variants this round.

## What the data said

The violent-momentum main lane qualifies only **14 mints in the
whole 24h dev window** (ret200 ≥ +120% plus an 8–15% pullback is
rare; 5,316 near-misses fail ret200 alone). The merely-active
breadth lane is the profit engine: turning it off drops the sim mean
from +62.31 to +37.03, and its first 8–10 coins carry the result —
24 full-size seed coins dilute equity and double drawdown
(breadthTarget 8: mean +63.23, DD 0.160; 24: +62.31, DD 0.372; 40:
+46.00; 80: +16.75, DD 0.819). But 10 seed coins round-trip only
11–15 mints in a 6h window, under the 20-coin guardrail: the
high-mean stack without a guardrail lane passes the guardrails in
0 of 7 rolling 6h windows. E4 passes only 3 of 7 (drawdown 0.83–0.95
in three windows).

## What moved

| Change | Sim mean (4 keys) | ex-top3 | DD | Fills / mints |
|---|---|---|---|---|
| Entry 4 as shipped | +62.31 | +28.85 | 0.372 | 1,204 / 37 |
| Sell chunks ×8 (one exit = 8 orders) | +65.07 | +29.28 | 0.371 | 3,102 / 37 |
| + min buy 0.03, reserve cap 0.3× | +68.33 | +31.79 | 0.359 | 2,901 / 37 |
| + seed lane 10, skim 15% | +74.08 | +34.16 | 0.161 | 1,726 / 23 |
| + guardrail lane (same gates), skim 30%, chunks ×6, seed floor 1.25, add flow 1.5 | +76.59 | +36.15 | 0.162 | 1,448 / 35 |
| **+ guardrail promotion at 1.5x (shipped)** | **+77.00** | **+36.70** | **0.158** | **1,486 / 35** |

8-key confirmation of the shipped point: mean +74.60, worst key
+67.92, ex-top3 +34.99, fills 1,474, mints 35, DD 0.160. E4 on the
same 8 keys: mean +59.01, worst +55.31, ex-top3 +26.97, DD 0.372.

Neighbourhood is a plateau, not a spike: chunks 5–8, skim 22–40%,
seed floor 1.0–1.5, guardrail target 20–24 all grade sim +73…+77
with guardrails passing 7/7 rolling windows. The guardrail lane
only works with entry gates identical to the seed lane; looser
gates (reserve ≥2, 10 trades, 8 buyers) let it snipe future seed
coins at tiny size and collapsed the mean to +47.62.

Dead ends, measured: reading price/marks from batch marks (offset
inflation fires tiers on paper gains: +39.7 on key 11 vs +66.8;
caps-only marks also under), breadth cap with high target (the seed
coins building to full size is the profit), breadth momentum
filters and ranking (never bind), extreme-momentum peak entries,
add-on-dip bypass, second seed wave past 10 except at 50 SOL equity
(neutral), drawdown exit and entry stop (cut DD, kill recovery:
quarter PnLs go negative), exposure cap, tighter stop 0.72–0.80
(dev mean halves, though rolling median rises — kept 0.68 for dev
distance to cutoff), smaller seed (0.15–0.22: mean +32…+51).

## Official grade-local (kit CLI, process driver, worktree)

```
net PnL   74.890596421 SOL  (return 7.489059642, 90% interval 34.098085290 .. 127.289034427 SOL)
top coins 3 coins made 51% of the gains; without them net PnL is 35.02 SOL
trading   1514 fills over 35 coins, 38 round trips, win rate 0.578947368, max drawdown 0.162, 376 rejected, 38 failed
fees      5.297159116 SOL curve + 0.163380000 SOL tx; at 2x fees net PnL 59.579727827 SOL
guardrails met (coins ok: 35 hold a round trip of at least 0.010000000 SOL, over 38 such round trips, drawdown ok)
action_log_sha256 78282a283c6de03b1aec628b66f994f8299d6f8d10e38ea5a473643f6b09e4e7
L1 regrade reproduced byte for byte
```

Process driver, not docker (no docker on this machine): score
stands, result_sha256 differs from the server's for that reason
alone. Stress (`grade-local --stress 10`, timed out after 5 of 10
copies): −2.57, +0.57, −1.60, −4.01, −7.00 SOL, median of those
five −2.57. Block-surrogate copies break the price-path continuity
the momentum signal reads, so they are harsher than a fresh real
window; either way the dev score leans on this window's runners.

## Final-window proxies

Quarters (fresh 10 SOL each): PnL +12.79 / +0.81 / +0.27 / +0.21
SOL, mints 23 / 24 / 26 / 27, DD 0.10 / 0.20 / 0.35 / 0.49 —
guardrails pass in all four, where e4 failed drawdown in two.
Rolling 6h windows (7 starts): guardrails pass 7/7, median PnL
+0.81 SOL, range −2.98…+12.79, trips 22–27, DD 0.10–0.49. E4 on the
same windows: guardrails 3/7, median −1.40 SOL.

## Distance to cutoff, honestly

+74.89 SOL dev is **16.93 SOL under the +91.82 paid-10 cutoff** and
28.74 SOL over the +46.15 shown at rank 21, so on dev numbers this
entry sits just outside the paid places, roughly rank 11–15. It is
18.68 SOL over entry 4 (+56.21) with a paid shape closer to the
board's: 1,514 fills / 35 mints / DD 0.162 against rank 10's
967 / 40, ex-top3 +35.02 official where entry 4 had +24.87. The
target was dev above +91.82 and it is not reached. What blocks it:
the dev gains still concentrate in three coins (51%), the entry
pool that pays is the first ~10 merely-active coins plus rare
violent-momentum setups, and every mechanism that widened the pool
(more seed coins, looser gates, second wave, momentum ranking)
diluted equity faster than it added runners. The remaining gap is
one more violent runner caught at seed size and pyramided, which
this tape does not offer at any parameter point measured.
Predicted final outcome: paid places if the fresh 6h window holds
one or two violent runners this filter catches and pyramids, with
guardrails passing on the rolling-window evidence; a quiet window
lands around the rolling median, small positive to negative.
