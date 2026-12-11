const Poker = (() => {
  const STARTING_STACK = 2000;
  const BLINDS = [20, 30, 40, 60, 100, 160, 240, 400];
  const HANDS_PER_LEVEL = 6;
  const STREETS = ["Pre-flop", "Flop", "Turn", "River"];
  const HANDS = ["High card", "Pair", "Two pair", "Three of a kind", "Straight", "Flush", "Full house", "Four of a kind", "Straight flush"];
  const RANKS = [, , "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Jack", "Queen", "King", "Ace"];
  // Luna's read of the player starts from these guesses and moves toward what she sees.
  const FOLD_PRIOR = { hits: 2, tries: 5 };
  const RAISE_PRIOR = { hits: 2, tries: 7 };
  const TYPICAL_FOLD_RATE = FOLD_PRIOR.hits / FOLD_PRIOR.tries;
  const TYPICAL_AGGRESSION = RAISE_PRIOR.hits / RAISE_PRIOR.tries;
  const DECK = Array.from({ length: 52 }, (_, id) => ({ id, rank: 2 + id % 13, suit: Math.floor(id / 13) }));

  function straight(ranks) {
    const values = new Set(ranks);
    if (values.has(14)) values.add(1);
    for (let high = 14; high >= 5; high--) {
      if ([0, 1, 2, 3, 4].every((offset) => values.has(high - offset))) return high;
    }
    return 0;
  }

  function rankHand(cards) {
    const suits = [[], [], [], []];
    const counts = Array(15).fill(0);
    for (const { rank, suit } of cards) {
      counts[rank]++;
      suits[suit].push(rank);
    }
    const ranks = [];
    for (let rank = 14; rank >= 2; rank--) if (counts[rank]) ranks.push(rank);
    const flush = suits.find((suit) => suit.length >= 5);
    const straightFlush = flush && straight(flush);
    if (straightFlush) return [8, straightFlush];
    const quads = ranks.find((rank) => counts[rank] === 4);
    if (quads) return [7, quads, ranks.find((rank) => rank !== quads)];
    const trips = ranks.find((rank) => counts[rank] === 3);
    const pairs = ranks.filter((rank) => counts[rank] >= 2 && rank !== trips);
    if (trips && pairs.length) return [6, trips, pairs[0]];
    if (flush) return [5, ...flush.sort((a, b) => b - a).slice(0, 5)];
    const sequence = straight(ranks);
    if (sequence) return [4, sequence];
    if (trips) return [3, trips, ...ranks.filter((rank) => rank !== trips).slice(0, 2)];
    if (pairs.length >= 2) return [2, ...pairs.slice(0, 2), ranks.find((rank) => !pairs.slice(0, 2).includes(rank))];
    if (pairs.length) return [1, pairs[0], ...ranks.filter((rank) => rank !== pairs[0]).slice(0, 3)];
    return [0, ...ranks.slice(0, 5)];
  }

  const plural = (rank) => RANKS[rank] + (rank === 6 ? "es" : "s");

  // A rank from rankHand() in words, written to sit inside a sentence ("pair of Kings").
  function describe([category, a, b]) {
    switch (category) {
      case 8: return a === 14 ? "royal flush" : `straight flush, ${RANKS[a]} high`;
      case 7: return `four ${plural(a)}`;
      case 6: return `full house, ${plural(a)} over ${plural(b)}`;
      case 5: return `flush, ${RANKS[a]} high`;
      case 4: return `straight, ${RANKS[a]} high`;
      case 3: return `three ${plural(a)}`;
      case 2: return `two pair, ${plural(a)} and ${plural(b)}`;
      case 1: return `pair of ${plural(a)}`;
      default: return `${RANKS[a]} high`;
    }
  }

  // The ids of the five cards that make the best hand, so the table can light them up.
  function bestFive(cards) {
    let best = null;
    let bestRank = null;
    const pick = (start, chosen) => {
      if (chosen.length === 5) {
        const rank = rankHand(chosen);
        if (!best || compare(rank, bestRank) > 0) [best, bestRank] = [[...chosen], rank];
        return;
      }
      for (let i = start; i < cards.length; i++) pick(i + 1, [...chosen, cards[i]]);
    };
    pick(0, []);
    return best.map((card) => card.id);
  }

  function compare(left, right) {
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
      const difference = (left[i] ?? 0) - (right[i] ?? 0);
      if (difference) return Math.sign(difference);
    }
    return 0;
  }

  function swapWithRandom(cards, index, random) {
    const other = index + Math.floor(random() * (cards.length - index));
    [cards[index], cards[other]] = [cards[other], cards[index]];
  }

  class Match {
    constructor(random = Math.random) {
      this.random = random;
      this.stacks = [STARTING_STACK, STARTING_STACK];
      this.button = 1 - Math.floor(random() * 2);
      this.handNumber = 0;
      this.wins = [0, 0];
      this.ties = 0;
      // What Luna has seen the player do, kept for the whole match.
      this.read = { faced: 0, folded: 0, acts: 0, raises: 0 };
      this.result = null;
      this.deal();
    }

    get level() {
      return Math.min(BLINDS.length - 1, Math.floor((this.handNumber - 1) / HANDS_PER_LEVEL));
    }

    get finished() {
      return Boolean(this.result && this.stacks.includes(0));
    }

    deal() {
      if (this.handNumber && (!this.result || this.finished)) return false;
      this.handNumber++;
      this.button = 1 - this.button;
      this.bigBlind = BLINDS[this.level];
      this.street = 0;
      this.actor = this.button;
      this.runout = false;
      this.board = [];
      this.holes = [[], []];
      this.bets = [0, 0];
      this.committed = [0, 0];
      this.pot = 0;
      this.minRaise = this.bigBlind;
      this.aggressor = null;
      this.result = null;
      this.history = [];
      this.pending = new Set([0, 1]);
      this.deck = [...DECK];
      for (let i = 0; i < this.deck.length - 1; i++) swapWithRandom(this.deck, i, this.random);
      for (let i = 0; i < 2; i++) {
        this.holes[this.button].push(this.deck.pop());
        this.holes[1 - this.button].push(this.deck.pop());
      }
      this.pay(this.button, Math.floor(this.bigBlind / 2), "small");
      this.pay(1 - this.button, this.bigBlind, "big");
      this.resolveTurn();
      return true;
    }

    pay(seat, requested, type) {
      const amount = Math.min(this.stacks[seat], requested);
      this.stacks[seat] -= amount;
      this.bets[seat] += amount;
      this.committed[seat] += amount;
      this.pot += amount;
      this.history.push({ type, seat, amount, total: this.bets[seat] });
    }

    legal() {
      if (this.actor === null || this.result || this.runout) return null;
      const seat = this.actor;
      const other = 1 - seat;
      const high = Math.max(...this.bets);
      const max = Math.min(this.bets[seat] + this.stacks[seat], this.bets[other] + this.stacks[other]);
      const min = high ? high + this.minRaise : this.bigBlind;
      return {
        call: Math.min(this.stacks[seat], high - this.bets[seat]),
        min: Math.min(min, max),
        max,
        canRaise: this.stacks[other] > 0 && max > high,
        opening: high === 0,
        ownLimit: this.bets[seat] + this.stacks[seat],
      };
    }

    act(type, total) {
      const legal = this.legal();
      if (!legal) return false;
      const seat = this.actor;
      const other = 1 - seat;
      const high = Math.max(...this.bets);
      const pressed = this.aggressor === 1 && legal.call > 0;
      if (type === "fold" && legal.call) {
        this.note(seat, type, pressed);
        this.history.push({ type, seat });
        this.settle(other, false);
        return true;
      }
      if (type === "raise" && legal.canRaise && Number.isInteger(total) && total >= legal.min && total <= legal.max) {
        this.note(seat, type, pressed);
        this.aggressor = seat;
        this.pay(seat, total - this.bets[seat], legal.opening ? "bet" : "raise");
        this.minRaise = Math.max(this.minRaise, total - high);
        this.pending = new Set([other]);
      } else if (type === "pass") {
        this.note(seat, type, pressed);
        if (legal.call) this.pay(seat, legal.call, "call");
        else this.history.push({ type: "check", seat });
        this.pending.delete(seat);
      } else {
        return false;
      }
      this.actor = other;
      this.resolveTurn();
      return true;
    }

    // Counts the player's habits: how often they bet or raise, and how often they fold to Luna's bets.
    note(seat, type, pressed) {
      if (seat !== 0) return;
      this.read.acts++;
      if (type === "raise") this.read.raises++;
      if (pressed) {
        this.read.faced++;
        if (type === "fold") this.read.folded++;
      }
    }

    resolveTurn() {
      if (this.stacks.includes(0)) {
        const owing = this.bets[0] < this.bets[1] ? 0 : 1;
        if (this.bets[0] !== this.bets[1] && this.stacks[owing] > 0) {
          this.actor = owing;
          return;
        }
        this.refundUncalled();
        this.actor = null;
        this.runout = true;
        if (this.street === 3) this.showdown();
        return;
      }
      if (this.pending.size) return;
      if (this.street === 3) {
        this.showdown();
      } else {
        this.reveal();
        this.actor = 1 - this.button;
        this.pending = new Set([0, 1]);
      }
    }

    refundUncalled() {
      const amount = Math.abs(this.bets[0] - this.bets[1]);
      if (!amount) return;
      const seat = this.bets[0] > this.bets[1] ? 0 : 1;
      this.bets[seat] -= amount;
      this.committed[seat] -= amount;
      this.stacks[seat] += amount;
      this.pot -= amount;
      this.history.push({ type: "refund", seat, amount });
    }

    reveal() {
      this.street++;
      this.bets = [0, 0];
      this.minRaise = this.bigBlind;
      this.aggressor = null;
      this.deck.pop();
      const count = this.street === 1 ? 3 : 1;
      for (let i = 0; i < count; i++) this.board.push(this.deck.pop());
      this.history.push({ type: "street", street: this.street });
    }

    advanceRunout() {
      if (!this.runout) return false;
      if (this.street === 3) this.showdown();
      else this.reveal();
      return true;
    }

    showdown() {
      const ranks = this.holes.map((hole) => rankHand([...hole, ...this.board]));
      const outcome = compare(...ranks);
      this.settle(outcome === 0 ? null : outcome === 1 ? 0 : 1, true, ranks);
    }

    settle(winner, showdown, ranks = []) {
      this.refundUncalled();
      const pot = this.pot;
      if (winner === null) {
        this.stacks[0] += pot / 2;
        this.stacks[1] += pot / 2;
        this.ties++;
      } else {
        this.stacks[winner] += pot;
        this.wins[winner]++;
      }
      this.result = { winner, showdown, ranks, pot };
      this.pot = 0;
      this.actor = null;
      this.runout = false;
    }

    aiView() {
      const legal = this.legal();
      if (this.actor !== 1 || !legal) return null;
      return {
        hole: this.holes[1], board: this.board, pot: this.pot, street: this.street,
        bet: this.bets[1], bigBlind: this.bigBlind, inPosition: this.button === 1, legal,
        level: this.level,
        read: {
          foldRate: (this.read.folded + FOLD_PRIOR.hits) / (this.read.faced + FOLD_PRIOR.tries),
          aggression: (this.read.raises + RAISE_PRIOR.hits) / (this.read.acts + RAISE_PRIOR.tries),
        },
      };
    }
  }

  function equity(hole, board, random) {
    const known = new Set([...hole, ...board].map((card) => card.id));
    const unseen = DECK.filter((card) => !known.has(card.id));
    const draws = 7 - board.length;
    const riverRank = board.length === 5 ? rankHand([...hole, ...board]) : null;
    const trials = 144;
    let score = 0;
    for (let i = 0; i < trials; i++) {
      for (let j = 0; j < draws; j++) swapWithRandom(unseen, j, random);
      const community = [...board, ...unseen.slice(2, draws)];
      const outcome = compare(riverRank ?? rankHand([...hole, ...community]), rankHand([unseen[0], unseen[1], ...community]));
      score += (outcome + 1) / 2;
    }
    return score / trials;
  }

  function chooseAI(view, random = Math.random) {
    const { hole, board, pot, bet, bigBlind, street, inPosition, legal, level = 0, read } = view;
    // nerve: 0 at the first blind level, 1 at the last. Luna plays bolder as the moon fills.
    const nerve = level / (BLINDS.length - 1);
    const foldRate = read?.foldRate ?? TYPICAL_FOLD_RATE;
    const aggression = read?.aggression ?? TYPICAL_AGGRESSION;
    // She bluffs more against a player who folds a lot, and less against one who never does.
    const bluffBias = Math.max(0.4, Math.min(2.2, foldRate / TYPICAL_FOLD_RATE)) * (1 + 0.6 * nerve);
    // She trusts the bets of a quiet player and calls lighter against one who bets all the time.
    const trust = Math.max(-0.06, Math.min(0.05, (TYPICAL_AGGRESSION - aggression) * 0.22));
    const chance = equity(hole, board, random);
    const variance = (random() - 0.5) * 0.12;
    const strength = chance + variance + (inPosition ? 0.025 : 0);
    const draw = random();
    const odds = legal.call / (pot + legal.call);
    const pressure = legal.call / (legal.ownLimit - bet);
    const callThreshold = Math.max(street ? 0.35 : 0.39, odds + 0.055) + pressure * 0.18 + (legal.call ? trust : 0);
    const valueRaise = strength > (legal.call ? 0.69 + pressure * 0.23 : 0.59) - 0.04 * nerve;
    const bluff = !valueRaise && strength < 0.49 && draw < (legal.call ? 0.035 : 0.11) * bluffBias && pressure < 0.2;
    if (legal.canRaise && (valueRaise || bluff)) {
      const fraction = bluff ? 0.48 : 0.42 + draw * 0.32;
      const desired = street === 0 && legal.max <= 4 * bigBlind + legal.min
        ? legal.min
        : bet + legal.call + Math.round((pot + legal.call) * fraction);
      return { type: "raise", total: Math.max(legal.min, Math.min(legal.max, desired)), bluff };
    }
    return { type: legal.call && strength < callThreshold ? "fold" : "pass" };
  }

  return { Match, DECK, HANDS, STREETS, BLINDS, HANDS_PER_LEVEL, STARTING_STACK, compare, rankHand, describe, bestFive, chooseAI };
})();

if (typeof module !== "undefined") module.exports = Poker;
