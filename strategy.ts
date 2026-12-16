// Momentum pullback bot, Dec 15 pump.fun paper sprint, entry e5.
//
// One constraint shapes the whole design: a buy in a single batch
// spends at most 1% of the coin's real SOL reserve. Nobody opens
// at full size here. A position gets built tranche by tranche
// over many batches, and it only reaches real size if the move
// stays alive long enough to keep feeding it. Capital is 10 SOL
// and the score is net PnL, so a large number needs one coin
// that runs hard, a seed inside it early, and banked profit from
// that same coin recycled into a bigger cost basis. Thin
// positions across many quiet coins never compound; the batch
// cap starves each one before it matters.
//
// The entry filter asks for violence first, then a small
// give-back. Price must sit at least 120% over its level roughly
// 200 slots back, and 8-15% under the peak print at the same
// time. Paying the peak tick means buying the top of the first
// wave and eating the first pullback at full seed. Waiting for
// a deeper dip reads safer and grades worse: past roughly 15%
// under peak on a bonding curve, the coin is usually dumping,
// and deep-dip forward returns on this tape are negative. The
// band stays narrow on purpose. Most batches qualify nothing.
//
// Four mechanisms support that core:
//   * seed-lane entries in the first 10 merely-active coins,
//     built to full ladder size — on this tape that lane, not
//     the violent-momentum filter (14 qualifying mints in 24h),
//     is where the money is — plus a tiny guardrail lane that
//     racks up the remaining round trips for the 20-coin
//     guardrail a 6h final demands;
//   * winner tiers that raise a held coin's cost target, as a
//     fraction of marked equity, each time its best mark crosses
//     a rung — size follows payoff already shown, not hoped for;
//   * partial banks at mark rungs and a light skim between them,
//     recycling cash toward the next seed while a stub rides;
//   * exits for losers (stop versus cost, reserve collapse, flow
//     reversal, stale tape, time stop) and a trailing exit that
//     arms only after the position has proven itself.
//
// When marked equity falls well under its running peak, a brake
// shrinks every cost target. It never forces a sale. The trough
// is usually marks plunging on open positions, and selling into
// it locks in the loss the trailing exit exists to sidestep.
//
// Entry e5 retune, measured against e4 (+56.21 SOL dev) in a
// ~420-variant tournament on this kit: sells chunk into six
// orders per batch so exits and harvests actually complete under
// the reserve cap, the seed lane shrinks from 24 coins to 10, a
// guardrail lane with identical entry gates covers the 20-coin
// round-trip guardrail at 3%-of-equity size and promotes its
// runners to the seed lane at a 1.5x mark, cost targets cap at
// 30% of real reserve, the seed floor drops to 1.25 SOL, adds
// need 1.5 SOL of decayed inflow, and the skim rises to 30%
// every 6 slots now that chunked sells can execute it. The
// paid-10 dev cutoff is +91.82 SOL; TEST_RESULTS.md carries the
// numbers, including where this entry still falls short.
//
// Sells are chunked so the quoted SOL out stays under the coin's
// real reserve; the harness rejects a sell whose quote exceeds it.
// Decisions read batch slots and events only — no clock, no
// environment, no randomness, no network — so a replay of the same
// batches always produces the same orders.

import type { Batch, BotState, OrderInput } from './vendor/makefun-bot.ts';

export interface Params {
  // Main entry filter. Sentinels: maxAge 0 = no age limit,
  // ret50Min / ret200Min / flowRMin at -9 = that check is off.
  rMin: number;
  rMax: number;
  minTrades: number;
  minBuyers: number;
  minBuyShare: number;
  flowMin: number;
  flowHalfLife: number;
  maxAge: number;
  launchMultMin: number;
  dipMin: number;
  dipMax: number;
  ret50Min: number;
  ret200Min: number;
  flowRMin: number;
  maxPositions: number;
  reentryCooldown: number;
  // Position sizing. A new position aims at seedFrac of marked
  // equity, never under seedFloor SOL. Each tier replaces that
  // fraction once the best mark multiple reaches its rung, so a
  // coin that doubled gets sized like a coin that doubled.
  seedFrac: number;
  seedFloor: number;
  tierMarks: number[];
  tierFracs: number[];
  capUse: number;
  buyEvery: number;
  addMaxMult: number;
  addFlowMin: number;
  addDipMax: number;
  cashReserveFrac: number;
  // Harvest settings. Crossing a bankMarks rung sells bankFrac
  // of the position; with bankRepeat on, the same rung sells
  // again after price pushes bankRepeatMult past the last bank,
  // at least bankRepeatEvery slots later. The skim sells
  // skimFrac every skimEvery slots while the mark holds over
  // skimArmMult and skimPct over cost.
  bankMarks: number[];
  bankFrac: number;
  skimPct: number;
  skimArmMult: number;
  skimFrac: number;
  skimEvery: number;
  bankRepeat: number;
  bankRepeatMult: number;
  bankRepeatEvery: number;
  // Exits.
  stopMult: number;
  trailArmMult: number;
  trailDrop: number;
  rExit: number;
  flowExit: number;
  staleSlots: number;
  timeStop: number;
  timeStopMult: number;
  // Breadth lane for the round-trip guardrail. breadthScoreFlow 1
  // ranks breadth candidates by flow instead of sending them last.
  breadthTarget: number;
  breadthFrac: number;
  breadthFlow: number;
  breadthTrades: number;
  breadthBuyers: number;
  breadthRMin: number;
  breadthRMax: number;
  breadthAge: number;
  breadthScoreFlow: number;
  // Drawdown brake: cost targets scale by brakeF1 once equity
  // drawdown passes brakeDd1, by brakeF2 past brakeDd2. New entries
  // stop entirely past entryDdStop (9 = never).
  brakeDd1: number;
  brakeF1: number;
  brakeDd2: number;
  brakeF2: number;
  entryDdStop: number;
  // e5 method switches. Every default below reproduces e4 exactly;
  // the tournament turns them on one family at a time.
  // useMarks: 1 reads only the order caps (buy cap, sellable cap)
  // from the batch marks for held or pending mints; 2 also reads
  // price, reserve, and sell quotes from marks. Marks carry the
  // harness's own-fill offset; raw event reserves do not, which is
  // why e4 ate 286 buy rejects for max_order_size on dev. Mode 2
  // grades worse: offset-inflated marks fire tiers and banks on
  // paper gains the raw curve has not paid yet.
  useMarks: number;
  minBuyAmt: number;
  sellCapFrac: number;
  sellChunks: number;
  // Breadth-lane redesign: cap a breadth position's cost target
  // until its mark proves a tier, exit it faster, reserve slots
  // for the main lane, rank or filter it by momentum, and let it
  // re-enter after cooldown. 0 / -9 / 9 sentinels keep e4.
  breadthCapFrac: number;
  breadthTimeStop: number;
  breadthStopMult: number;
  breadthSlots: number;
  breadthRet200Min: number;
  breadthRet50Min: number;
  breadthScoreMode: number;
  breadthReentry: number;
  // A coin that already proved a 1.8x mark waits only cooldownWin
  // slots before qualifying again (0 = same as reentryCooldown
  // when set equal; default keeps e4's single cooldown).
  cooldownWin: number;
  // Extreme momentum may be bought nearer the peak: ret200 at or
  // over extremeRet relaxes the dip ceiling to extremeDipMax.
  extremeRet: number;
  extremeDipMax: number;
  // Adds may bypass the average-cost cap on a real dip from peak.
  addDipBypass: number;
  // Cost target never exceeds reserveCapMult times real reserve.
  reserveCapMult: number;
  // Guardrail lane (lane 3): tiny quick-cycle positions whose only
  // job is the 20-coin round-trip guardrail in a 6h final, where
  // the seed lane alone round-trips 11-15 coins. It enters only
  // while total round trips plus committed positions sit under
  // guardTarget, caps cost at guardCapFrac of equity, and exits
  // on a small bank, a tight stop, or a short clock. 0 = off.
  guardTarget: number;
  guardCapFrac: number;
  guardTimeStop: number;
  guardStopMult: number;
  guardBankMult: number;
  guardSlots: number;
  guardRMin: number;
  guardTrades: number;
  guardBuyers: number;
  guardFlow: number;
  // Total open cost may not pass exposureCap times equity
  // (0 = off), and past ddExit equity drawdown losing positions
  // are sold instead of merely shrinking future targets (0 = off).
  exposureCap: number;
  ddExit: number;
  // Second seed wave: once marked equity reaches waveEquity SOL,
  // the seed lane may open waveExtra more coins past breadthTarget.
  // Early breadth dilutes; breadth bought with banked profit is a
  // different trade. 0 = off.
  waveExtra: number;
  waveEquity: number;
  // A guardrail position whose mark reaches guardPromoteMult is
  // promoted to the seed lane instead of banked out tiny. 0 = off.
  guardPromoteMult: number;
}

export const DEFAULT_PARAMS: Params = {
  // Entry band: violent momentum bought 8-15% under peak, on a
  // curve holding 4-60 SOL of real reserve. Under 4 SOL the 1%
  // batch cap makes tranches too small to matter; over 60 the
  // move has usually matured and the easy multiple is gone.
  rMin: 4,
  rMax: 60,
  minTrades: 25,
  minBuyers: 15,
  minBuyShare: 0.5,
  flowMin: 0.8,
  flowHalfLife: 250,
  maxAge: 3000,
  launchMultMin: 1,
  dipMin: 0.85,
  dipMax: 0.92,
  ret50Min: -9,
  ret200Min: 1.2,
  flowRMin: -9,
  maxPositions: 5,
  reentryCooldown: 400,
  // Seed target is a quarter of marked equity, floored at 1.25
  // SOL: e4's 2 SOL floor forced full-size seeds into the first
  // coins of a fresh window, and the rolling 6h windows that
  // broke the 50% drawdown guardrail all started that way. A
  // runner that keeps proving itself may reach 180% of equity in
  // cost, capped at 30% of the coin's real reserve so the exit
  // quote can actually be paid. Adds stop once price passes 1.4x
  // the position's average cost and need strong live inflow
  // (1.5 SOL decayed) behind them, not merely a high mark.
  seedFrac: 0.25,
  seedFloor: 1.25,
  tierMarks: [1.4, 2.0, 3.0, 4.5],
  tierFracs: [0.12, 0.35, 0.9, 1.8],
  capUse: 1.0,
  buyEvery: 1,
  addMaxMult: 1.4,
  addFlowMin: 1.5,
  addDipMax: 0.7,
  cashReserveFrac: 0.03,
  // Banks sell 30% at every rung from 1.5x upward, and the skim
  // between rungs sells 30% every 6 slots past a 1.8x mark. That
  // heavy skim only pays because sells are chunked (below): in
  // e4 one sell order per batch dribbled out under the reserve
  // cap, so harvesting late was harvesting never.
  bankMarks: [1.5, 2, 3, 5, 8],
  bankFrac: 0.3,
  skimPct: 0.1,
  skimArmMult: 1.8,
  skimFrac: 0.3,
  skimEvery: 6,
  bankRepeat: 1,
  bankRepeatMult: 1.25,
  bankRepeatEvery: 20,
  // Losers get cut at 0.68x cost. The trail sits 25% under peak
  // price and arms only after a 1.8x best mark, because entries
  // start below the peak by design: a tighter or earlier trail
  // reads an ordinary second pullback as a reversal and exits
  // runners that were merely pausing.
  stopMult: 0.68,
  trailArmMult: 1.8,
  trailDrop: 0.25,
  rExit: 1.2,
  flowExit: -8,
  staleSlots: 3000,
  timeStop: 350,
  timeStopMult: 1.05,
  // The seed lane opens only 10 merely-active coins at full
  // ladder size; e4's 24 diluted equity across coins that never
  // ran and doubled drawdown. The guardrail lane below racks up
  // the remaining round trips at tiny size instead.
  breadthTarget: 10,
  breadthFrac: 0.02,
  breadthFlow: 0.8,
  breadthTrades: 25,
  breadthBuyers: 15,
  breadthRMin: 4,
  breadthRMax: 60,
  breadthAge: 3000,
  breadthScoreFlow: 0,
  brakeDd1: 0.2,
  brakeF1: 0.4,
  brakeDd2: 0.32,
  brakeF2: 0.2,
  entryDdStop: 9,
  useMarks: 0,
  // Tranches under 0.03 SOL mostly die as zero-amount rejects or
  // pay tx fees to move nothing; skipping them grades higher.
  minBuyAmt: 0.03,
  sellCapFrac: 0.92,
  // Six sell orders per exit or harvest, each under the reserve
  // cap, in the same batch. This is the single biggest e5 change:
  // e4's one-order sells took many batches to leave a position
  // whose quote exceeded the cap, at whatever price remained.
  sellChunks: 6,
  breadthCapFrac: 0,
  breadthTimeStop: 0,
  breadthStopMult: 0,
  breadthSlots: 9,
  breadthRet200Min: -9,
  breadthRet50Min: -9,
  breadthScoreMode: 0,
  breadthReentry: 0,
  cooldownWin: 400,
  extremeRet: 99,
  extremeDipMax: 0.92,
  addDipBypass: 0,
  reserveCapMult: 0.3,
  // Guardrail lane on, with the same entry gates as the seed
  // lane: looser gates let it snipe future seed coins at tiny
  // size before they qualified for the ladder, which cost more
  // than the guardrail is worth. Same gates make it pure
  // overflow once the seed lane's 10 are spoken for.
  guardTarget: 22,
  guardCapFrac: 0.03,
  guardTimeStop: 150,
  guardStopMult: 0.85,
  guardBankMult: 1.2,
  guardSlots: 3,
  guardRMin: 4,
  guardTrades: 25,
  guardBuyers: 15,
  guardFlow: 0.8,
  exposureCap: 0,
  ddExit: 0,
  waveExtra: 0,
  waveEquity: 30,
  guardPromoteMult: 1.5,
};

const LAMPORTS = 1e9;
const NEVER = -1e9;

// Everything the bot remembers about one mint across batches.
interface CoinTrack {
  bornSlot: number;
  launchPx: number;
  tradeCount: number;
  buyCount: number;
  buyerSet: Set<string>;
  // Signed SOL flow, exponentially decayed toward the slot it was
  // last updated at; read it through flowAt() for the current slot.
  flowSol: number;
  flowAtSlot: number;
  peakPx: number;
  lastTradeAt: number;
  // Position bookkeeping, reset each time a fresh entry is opened.
  enteredAt: number;
  lastBuyAt: number;
  lastSkimAt: number;
  exitedAt: number;
  heldBefore: boolean;
  // Which lane opened the current position: 1 main, 2 breadth.
  lane: number;
  bestMarkMult: number;
  bankedRungs: Set<number>;
  lastBankPx: number;
  lastBankAt: number;
  cooldownSlots: number;
  // Recent trade prices for lookback returns. pxHist[histStart..]
  // is the live window; older entries are pruned lazily.
  pxHist: { slot: number; price: number }[];
  histStart: number;
}

function freshTrack(slot: number): CoinTrack {
  return {
    bornSlot: slot,
    launchPx: 0,
    tradeCount: 0,
    buyCount: 0,
    buyerSet: new Set(),
    flowSol: 0,
    flowAtSlot: slot,
    peakPx: 0,
    lastTradeAt: slot,
    enteredAt: -1,
    lastBuyAt: NEVER,
    lastSkimAt: NEVER,
    exitedAt: NEVER,
    heldBefore: false,
    lane: 0,
    bestMarkMult: 0,
    bankedRungs: new Set(),
    lastBankPx: 0,
    lastBankAt: NEVER,
    cooldownSlots: 400,
    pxHist: [],
    histStart: 0,
  };
}

// Return of `price` against the last trade at or before
// slot-horizon, or -9 when the tape does not reach that far back.
function lookbackReturn(t: CoinTrack, slot: number, horizon: number, price: number): number {
  const target = slot - horizon;
  let lo = t.histStart;
  let hi = t.pxHist.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (t.pxHist[mid]!.slot <= target) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  if (found < 0) return -9;
  const base = t.pxHist[found]!.price;
  return base > 0 ? price / base - 1 : -9;
}

export function createStrategy(p: Params) {
  const tracks = new Map<string, CoinTrack>();
  const roundTripped = new Set<string>();
  const guardTripped = new Set<string>();
  let peakEquity = 10;

  function track(mint: string, slot: number): CoinTrack {
    let t = tracks.get(mint);
    if (!t) {
      t = freshTrack(slot);
      tracks.set(mint, t);
    }
    return t;
  }

  return (state: BotState, batch: Batch): OrderInput[] => {
    const slot = batch.slot;
    const orders: OrderInput[] = [];
    const txFee = Number(state.txFeeLamports()) / LAMPORTS;

    // Fold this batch's events into the per-coin tracks. Only mints
    // that actually traded in this batch can become entry
    // candidates later: a setup that qualified a few batches ago
    // and went quiet is stale, because the live flow that justified
    // it is gone even if the lookback numbers still pass.
    const tradedNow: string[] = [];
    for (const e of batch.events) {
      const t = track(e.mint, slot);
      if (e.event === 'CreateEvent') {
        t.bornSlot = slot;
        const vt = Number(BigInt(e.virtual_token_reserves));
        t.launchPx = vt > 0 ? Number(BigInt(e.virtual_quote_reserves)) / vt : 0;
        continue;
      }
      if (e.event !== 'TradeEvent') continue;
      tradedNow.push(e.mint);
      const amt = Number(BigInt(e.quote_amount)) / LAMPORTS;
      t.flowSol =
        t.flowSol * Math.pow(0.5, (slot - t.flowAtSlot) / p.flowHalfLife) +
        (e.is_buy ? amt : -amt);
      t.flowAtSlot = slot;
      t.tradeCount += 1;
      if (e.is_buy) {
        t.buyCount += 1;
        t.buyerSet.add(e.user);
      }
      t.lastTradeAt = slot;
      const vt = Number(BigInt(e.virtual_token_reserves));
      const px = vt > 0 ? Number(BigInt(e.virtual_quote_reserves)) / vt : 0;
      if (px > t.peakPx) t.peakPx = px;
      t.pxHist.push({ slot, price: px });
      while (t.histStart < t.pxHist.length && t.pxHist[t.histStart]!.slot < slot - 400) {
        t.histStart += 1;
      }
      if (t.histStart > 512) {
        t.pxHist.splice(0, t.histStart);
        t.histStart = 0;
      }
    }
    for (const f of batch.fills) {
      if (f.side === 'sell' && f.status === 'filled' && !state.positions.has(f.mint)) {
        roundTripped.add(f.mint);
        if (tracks.get(f.mint)?.lane === 3) guardTripped.add(f.mint);
      }
    }

    // Readers over the curve state. Spot price is virtual quote
    // reserves divided by virtual token reserves; the reserve
    // figure is real SOL actually sitting in the curve, which is
    // what caps both buys and sell quotes. With useMarks on, held
    // and pending mints read the batch marks instead: marks carry
    // the offset of this bot's own fills, raw event reserves do
    // not, and the harness caps orders against the offset figure.
    const markMap = new Map<string, (typeof batch.marks)[number]>();
    if (p.useMarks >= 1) for (const m of batch.marks) markMap.set(m.mint, m);
    const priceOf = (mint: string): number => {
      const mk = p.useMarks === 2 ? markMap.get(mint) : undefined;
      if (mk) {
        const vt = Number(BigInt(mk.virtual_token_reserves));
        return vt > 0 ? Number(BigInt(mk.virtual_quote_reserves)) / vt : 0;
      }
      const c = state.curves.get(mint);
      if (!c || c.virtual_token_reserves === 0n) return 0;
      return Number(c.virtual_quote_reserves) / Number(c.virtual_token_reserves);
    };
    const reserveOf = (mint: string): number => {
      const mk = p.useMarks === 2 ? markMap.get(mint) : undefined;
      if (mk) return Number(BigInt(mk.real_quote_reserves)) / LAMPORTS;
      const c = state.curves.get(mint);
      return c ? Number(c.real_quote_reserves) / LAMPORTS : 0;
    };
    // What the curve would actually pay for `tokens`, net of its
    // 1.25% fee. Marks use this quote, never spot times tokens:
    // spot flatters a large position on a thin curve, and tier
    // targets sized off that fiction would chase money the curve
    // cannot pay out.
    const sellQuote = (mint: string, tokens: bigint): number => {
      const mk = p.useMarks === 2 ? markMap.get(mint) : undefined;
      const c = state.curves.get(mint);
      if (!mk && !c) return 0;
      const vq =
        Number(mk ? BigInt(mk.virtual_quote_reserves) : c!.virtual_quote_reserves) / LAMPORTS;
      const vt = Number(mk ? BigInt(mk.virtual_token_reserves) : c!.virtual_token_reserves);
      const n = Number(tokens);
      if (vt <= 0 || n <= 0) return 0;
      return ((n * vq) / (vt + n)) * 0.9875;
    };
    // Largest token amount whose quote stays under sellCapFrac of
    // the real reserve, so a chunked sell is never rejected for
    // quoting more SOL than the curve holds.
    const sellableTokens = (mint: string, tokens: bigint): bigint => {
      const mk = markMap.get(mint);
      const c = state.curves.get(mint);
      if (!mk && !c) return tokens;
      const vq =
        Number(mk ? BigInt(mk.virtual_quote_reserves) : c!.virtual_quote_reserves) / LAMPORTS;
      const vt = Number(mk ? BigInt(mk.virtual_token_reserves) : c!.virtual_token_reserves);
      const capQ =
        p.sellCapFrac *
        (Number(mk ? BigInt(mk.real_quote_reserves) : c!.real_quote_reserves) / LAMPORTS);
      if (vq <= capQ) return tokens;
      const tMax = (capQ * vt) / (vq - capQ);
      return tMax >= Number(tokens) ? tokens : BigInt(Math.max(0, Math.floor(tMax)));
    };
    const flowAt = (t: CoinTrack): number =>
      t.flowSol * Math.pow(0.5, (slot - t.flowAtSlot) / p.flowHalfLife);

    // Marked equity and the drawdown brake. peakEquity only
    // ratchets up inside a run, matching the peak the drawdown
    // guardrail measures from.
    let equity = Number(state.cash) / LAMPORTS;
    for (const [mint, h] of state.positions) equity += sellQuote(mint, h.token_amount);
    if (equity > peakEquity) peakEquity = equity;
    const dd = peakEquity > 0 ? 1 - equity / peakEquity : 0;
    const brake = dd > p.brakeDd2 ? p.brakeF2 : dd > p.brakeDd1 ? p.brakeF1 : 1;

    // Free cash and slot commitments, counting orders still in
    // flight. A pending buy has already spent its SOL and taken
    // its position slot; a pending sell blocks queueing another
    // sell on the same mint this batch.
    let free = Number(state.freeCashLamports()) / LAMPORTS;
    const pendingBuySol = new Map<string, number>();
    const pendingSell = new Set<string>();
    for (const pend of state.pending.values()) {
      if (pend.order.side === 'buy') {
        pendingBuySol.set(
          pend.order.mint,
          (pendingBuySol.get(pend.order.mint) ?? 0) +
            Number(BigInt(pend.order.quote_lamports)) / LAMPORTS,
        );
      } else {
        pendingSell.add(pend.order.mint);
      }
    }
    const committed = new Set<string>([...state.positions.keys(), ...pendingBuySol.keys()]);
    let totalCost = 0;
    for (const h of state.positions.values()) totalCost += Number(h.cost_lamports) / LAMPORTS;
    for (const v of pendingBuySol.values()) totalCost += v;
    const exposureOk = p.exposureCap === 0 || totalCost < p.exposureCap * equity;

    const queueSell = (mint: string, tokens: bigint): boolean => {
      if (tokens <= 0n || orders.length >= 16) return false;
      const n = sellableTokens(mint, tokens);
      if (n <= 0n) return false;
      // sellChunks splits one exit into several orders in the same
      // batch, each under the reserve cap, instead of dribbling
      // out over later batches at whatever price is left.
      const chunks = Math.max(1, Math.min(p.sellChunks, 16 - orders.length));
      let left = n;
      for (let i = 0; i < chunks && left > 0n; i++) {
        const part = i === chunks - 1 ? left : n / BigInt(chunks);
        if (part <= 0n) break;
        orders.push({ side: 'sell', mint, token_amount: part, max_slippage_bps: 10_000 });
        left -= part;
      }
      pendingSell.add(mint);
      return true;
    };
    const queueBuy = (mint: string, wantSol: number, lane = 0): boolean => {
      if (orders.length >= 16) return false;
      const mk = markMap.get(mint);
      const cap = mk
        ? (Number(BigInt(mk.real_quote_reserves)) / LAMPORTS) * 0.01
        : Number(state.maxBuyLamports(mint)) / LAMPORTS;
      const amt = Math.min(wantSol, cap * p.capUse, free - txFee);
      if (amt < p.minBuyAmt) return false;
      orders.push({
        side: 'buy',
        mint,
        quote_lamports: BigInt(Math.floor(amt * LAMPORTS)),
        max_slippage_bps: 10_000,
      });
      free -= amt + txFee;
      const t = track(mint, slot);
      t.lastBuyAt = slot;
      if (!committed.has(mint)) {
        // Fresh entry: the mark ladder and bank rungs start over.
        t.enteredAt = slot;
        t.bestMarkMult = 0;
        t.bankedRungs.clear();
        if (lane !== 0) t.lane = lane;
      }
      t.heldBefore = true;
      committed.add(mint);
      return true;
    };

    // Held positions get handled before any new entry, each in
    // the same order: exit check, then bank or skim, then the
    // pyramid add. A stopped-out position must not bank or add
    // in the batch that kills it. Adds read cash after queued
    // sells, so a banked rung can fund its own next tranche.
    for (const [mint, h] of state.positions) {
      const t = track(mint, slot);
      const c = state.curves.get(mint);
      if (!c || c.complete) continue;
      const price = priceOf(mint);
      const cost = Number(h.cost_lamports) / LAMPORTS;
      const mark = sellQuote(mint, h.token_amount);
      const markMult = cost > 0 ? mark / cost : 0;
      // The best mark only ratchets up: tier unlocks and the trail
      // arm latch on what the position has proven, so a pullback
      // does not un-prove a runner that already doubled.
      if (markMult > t.bestMarkMult) t.bestMarkMult = markMult;
      const avgPx = h.token_amount > 0n ? (cost * LAMPORTS) / Number(h.token_amount) : 0;
      const reserve = reserveOf(mint);
      const flow = flowAt(t);

      // Flow exit needs both deeply negative decayed flow and price
      // well under peak; flow alone dips on every quiet batch and
      // would shake out positions that are merely pausing.
      const trailHit =
        t.bestMarkMult >= p.trailArmMult &&
        t.peakPx > 0 &&
        price <= t.peakPx * (1 - p.trailDrop);
      const stopMult =
        t.lane === 2 && p.breadthStopMult > 0 ? p.breadthStopMult : p.stopMult;
      const timeStop =
        t.lane === 2 && p.breadthTimeStop > 0 ? p.breadthTimeStop : p.timeStop;
      if (
        t.lane === 3 &&
        p.guardPromoteMult > 0 &&
        markMult >= p.guardPromoteMult
      ) {
        t.lane = 2;
      }
      const guardExit =
        t.lane === 3 &&
        (markMult >= p.guardBankMult ||
          mark <= cost * p.guardStopMult ||
          (t.enteredAt > 0 && slot - t.enteredAt > p.guardTimeStop));
      const shouldExit =
        guardExit ||
        (p.ddExit > 0 && dd > p.ddExit && markMult < 1) ||
        mark <= cost * stopMult ||
        trailHit ||
        reserve < p.rExit ||
        (flow < p.flowExit && price < t.peakPx * 0.85) ||
        slot - t.lastTradeAt > p.staleSlots ||
        (timeStop > 0 &&
          t.enteredAt > 0 &&
          slot - t.enteredAt > timeStop &&
          mark < cost * p.timeStopMult);
      if (shouldExit) {
        if (!pendingSell.has(mint) && queueSell(mint, h.token_amount)) {
          t.exitedAt = slot;
          t.enteredAt = -1;
          // A proven runner may come back sooner than a stopped
          // loser; cooldownWin is the winner's wait.
          t.cooldownSlots =
            t.bestMarkMult >= p.trailArmMult ? p.cooldownWin : p.reentryCooldown;
        }
        continue;
      }

      // Harvesting. One rung banks per batch at most: the lowest
      // rung the mark has crossed that has not banked yet, or a
      // repeat of an old rung after a further 25% push. A bank
      // suppresses that batch's skim; the rung takes the larger
      // piece, and stacking both sells the runner down twice.
      if (!pendingSell.has(mint)) {
        let banked = false;
        for (let i = 0; i < p.bankMarks.length; i++) {
          const repeatOk =
            p.bankRepeat === 1 &&
            t.bankedRungs.has(i) &&
            slot - t.lastBankAt >= p.bankRepeatEvery &&
            (t.lastBankPx === 0 || price >= t.lastBankPx * p.bankRepeatMult);
          if (markMult >= p.bankMarks[i]! && (!t.bankedRungs.has(i) || repeatOk)) {
            const n = BigInt(Math.floor(Number(h.token_amount) * p.bankFrac));
            if (n > 0n && queueSell(mint, n)) {
              t.bankedRungs.add(i);
              t.lastSkimAt = slot;
              t.lastBankPx = price;
              t.lastBankAt = slot;
              banked = true;
            }
            break;
          }
        }
        if (
          !banked &&
          markMult >= p.skimArmMult &&
          mark >= cost * (1 + p.skimPct) &&
          slot - t.lastSkimAt >= p.skimEvery
        ) {
          const n = BigInt(Math.floor(Number(h.token_amount) * p.skimFrac));
          if (n > 0n && sellQuote(mint, n) > 0.02 && queueSell(mint, n)) {
            t.lastSkimAt = slot;
          }
        }
      }

      // The add chases whichever tier target the best mark has
      // unlocked; the highest matching rung wins. Before any rung
      // the target is the seed fraction itself, and that same
      // path builds a breadth seed up to full size, tranche by
      // tranche, if its coin starts running. Adds stop at 1.4x
      // average cost in e4: at e3's 1.65x cap the last tranches
      // sat underwater whenever the trailing exit fired.
      let targetFrac = p.seedFrac;
      for (let i = 0; i < p.tierMarks.length; i++) {
        if (t.bestMarkMult >= p.tierMarks[i]!) targetFrac = p.tierFracs[i]!;
      }
      let target = Math.max(p.seedFloor, targetFrac * brake * equity);
      // A breadth seed stays small until its mark proves the first
      // tier; only then does it earn the full ladder. Without the
      // cap every breadth coin builds to seed size and five of
      // them eat the equity the main lane needs.
      if (
        t.lane === 2 &&
        p.breadthCapFrac > 0 &&
        t.bestMarkMult < (p.tierMarks[0] ?? 1.4)
      ) {
        target = Math.min(target, Math.max(0.05, p.breadthCapFrac * brake * equity));
      }
      if (t.lane === 3) {
        target = Math.min(target, Math.max(0.05, p.guardCapFrac * equity));
      }
      if (p.reserveCapMult > 0) target = Math.min(target, p.reserveCapMult * reserve);
      const inFlight = pendingBuySol.get(mint) ?? 0;
      if (
        cost + inFlight < target &&
        slot - t.lastBuyAt >= p.buyEvery &&
        flow >= p.addFlowMin &&
        (avgPx === 0 ||
          price <= avgPx * p.addMaxMult ||
          (p.addDipBypass > 0 && t.peakPx > 0 && price <= t.peakPx * p.addDipBypass)) &&
        (t.peakPx === 0 || price >= t.peakPx * p.addDipMax) &&
        free > equity * p.cashReserveFrac &&
        (exposureOk || t.lane === 3)
      ) {
        queueBuy(mint, target - cost - inFlight);
      }
    }

    // Entries come only from mints that traded in this batch,
    // strongest first. The score multiplies decayed flow by the
    // square root of reserve. Flow ranks live demand; reserve
    // ranks how much size the 1% batch cap admits, since a
    // violent coin on a 4 SOL reserve absorbs 0.04 SOL a batch
    // and dies before reaching seed target. The square root
    // keeps reserve a tiebreak, so a big sleepy curve cannot
    // outrank a smaller one with buyers actually arriving.
    // Breadth candidates carry negative scores and sort last:
    // they fill leftover slots, never a slot a momentum setup
    // wanted. After an exit, the same mint waits out its
    // cooldown before qualifying again. A coin that just stopped
    // us out and bounces is the same knife with a fresh print.
    const seen = new Set<string>();
    const candidates: { mint: string; score: number }[] = [];
    // Seed-lane counting excludes guardrail-lane trips and slots,
    // so the guard lane cannot starve the lane that makes money.
    let committedNonGuard = 0;
    for (const mint of committed) if (tracks.get(mint)?.lane !== 3) committedNonGuard++;
    const seedTrips = roundTripped.size - guardTripped.size;
    for (const mint of tradedNow) {
      if (seen.has(mint) || committed.has(mint)) continue;
      seen.add(mint);
      const t = tracks.get(mint)!;
      const c = state.curves.get(mint);
      if (!c || c.complete) continue;
      const reserve = reserveOf(mint);
      const price = priceOf(mint);
      const flow = flowAt(t);
      const ret200 = lookbackReturn(t, slot, 200, price);
      const dipCeil = ret200 >= p.extremeRet ? p.extremeDipMax : p.dipMax;
      const mainLane =
        reserve >= p.rMin &&
        reserve <= p.rMax &&
        t.tradeCount >= p.minTrades &&
        t.buyerSet.size >= p.minBuyers &&
        t.tradeCount > 0 &&
        t.buyCount / t.tradeCount >= p.minBuyShare &&
        flow >= p.flowMin &&
        (p.maxAge === 0 || slot - t.bornSlot <= p.maxAge) &&
        (t.launchPx === 0 || price >= t.launchPx * p.launchMultMin) &&
        (t.peakPx === 0 ||
          (price <= t.peakPx * dipCeil && price >= t.peakPx * p.dipMin)) &&
        (p.ret50Min <= -9 || lookbackReturn(t, slot, 50, price) >= p.ret50Min) &&
        (p.ret200Min <= -9 || ret200 >= p.ret200Min) &&
        (p.flowRMin <= -9 || (reserve > 0 && flow / reserve >= p.flowRMin)) &&
        slot - t.exitedAt > t.cooldownSlots;
      if (mainLane) {
        candidates.push({ mint, score: flow * Math.sqrt(reserve) });
      } else if (
        seedTrips + committedNonGuard <
          p.breadthTarget + (equity >= p.waveEquity ? p.waveExtra : 0) &&
        committed.size < p.breadthSlots &&
        (!t.heldBefore ||
          (p.breadthReentry === 1 && slot - t.exitedAt > t.cooldownSlots)) &&
        reserve >= p.breadthRMin &&
        reserve <= p.breadthRMax &&
        t.tradeCount >= p.breadthTrades &&
        t.buyerSet.size >= p.breadthBuyers &&
        flow >= p.breadthFlow &&
        slot - t.bornSlot <= p.breadthAge &&
        (p.breadthRet200Min <= -9 || ret200 >= p.breadthRet200Min) &&
        (p.breadthRet50Min <= -9 ||
          lookbackReturn(t, slot, 50, price) >= p.breadthRet50Min)
      ) {
        // Breadth scores stay under every main-lane score. Modes:
        // 0 first-come, 1 flow, 2 ret200, 3 flow per reserve,
        // 4 ret50. Ranking only matters when several breadth
        // candidates compete for the same slot and cash.
        let rank = 0;
        if (p.breadthScoreMode === 1) rank = Math.min(0.8, flow * Math.sqrt(reserve) * 0.01);
        else if (p.breadthScoreMode === 2) rank = Math.min(0.8, Math.max(0, ret200) * 0.2);
        else if (p.breadthScoreMode === 3)
          rank = Math.min(0.8, reserve > 0 ? (flow / reserve) * 0.5 : 0);
        else if (p.breadthScoreMode === 4)
          rank = Math.min(0.8, Math.max(0, lookbackReturn(t, slot, 50, price)) * 0.4);
        else if (p.breadthScoreFlow === 1)
          rank = Math.min(0.8, flow * Math.sqrt(reserve) * 0.01);
        candidates.push({ mint, score: -0.9 + rank });
      } else if (
        p.guardTarget > 0 &&
        roundTripped.size + committed.size < p.guardTarget &&
        committed.size < p.guardSlots &&
        !t.heldBefore &&
        reserve >= p.guardRMin &&
        reserve <= p.breadthRMax &&
        t.tradeCount >= p.guardTrades &&
        t.buyerSet.size >= p.guardBuyers &&
        flow >= p.guardFlow &&
        slot - t.bornSlot <= p.breadthAge
      ) {
        candidates.push({ mint, score: -2 });
      }
    }
    candidates.sort((a, b) => b.score - a.score);
    for (const cand of candidates) {
      if (dd > p.entryDdStop) break;
      if (committed.size >= p.maxPositions) break;
      if (free <= equity * p.cashReserveFrac) break;
      const lane = cand.score >= 0 ? 1 : cand.score >= -1.5 ? 2 : 3;
      if (!exposureOk && lane !== 3) continue;
      const want =
        lane === 3
          ? Math.max(0.05, p.guardCapFrac * equity)
          : lane === 2
            ? Math.max(0.05, p.breadthFrac * equity)
            : Math.max(p.seedFloor, p.seedFrac * brake * equity);
      queueBuy(cand.mint, want, lane);
    }

    return orders;
  };
}
