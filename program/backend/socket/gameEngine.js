// Game terms: the code uses English names for the Hungarian rummy terms.
//   swapCard      – cserelap (handlap): the face-up card under the deck
//   goOutFromHand – handolás: going out in one turn straight from the hand
//                   ("kézből történő befejezés"), without an earlier meld
//   layOff        – szúrás: adding a card from the hand to a meld on the table

// Index 0 = '2', index 12 = 'Ace'. In A-2-3 runs the Ace is treated as index -1.
const RANK_ORDER = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King', 'Ace'];
const SUIT_ORDER = ['clubs', 'diamonds', 'hearts', 'spades'];

/**
 * @param {string} rank - A natural card's rank.
 * @returns {number} Its points: the number, J/Q/K 10, Ace 11.
 */
function cardValue(rank) {
  if (rank === 'Jack' || rank === 'Queen' || rank === 'King') return 10;
  if (rank === 'Ace') return 11;
  return parseInt(rank, 10);
}

/**
 * Builds an unshuffled deck: 2 packs for 2-4 players, 3 packs for 5-6,
 * with 3 jokers per pack. Card ids are unique within the deck.
 *
 * @param {number} playerCount - Number of players.
 * @returns {Array<object>} Cards as `{ id, suit, rank, value }`.
 */
function createDeck(playerCount) {
  const deckCount = playerCount < 5 ? 2 : 3;
  const deck = [];
  for (let i = 0; i < deckCount; i++) {
    for (const suit of SUIT_ORDER) {
      for (const rank of RANK_ORDER) {
        deck.push({ id: deck.length, suit, rank, value: cardValue(rank) });
      }
    }
  }
  for (let i = 0; i < deckCount * 3; i++) {
    deck.push({ id: deck.length, suit: null, rank: 'Joker', value: 15 });
  }
  return deck;
}

/**
 * Fisher-Yates shuffle, in place.
 *
 * @param {Array<object>} deck - Cards to shuffle.
 * @returns {Array<object>} The same array, shuffled.
 */
function shuffle(deck) {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    // eslint-disable-next-line no-param-reassign -- shuffles the given array in place
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/**
 * Takes the swap card from the top of the deck (the end of the array, where
 * draws come from too). It must be a natural card ("Cserelapként az első
 * természetes lap lesz felütve"): a joker goes back to a random place in the
 * deck, anywhere below the current top card (down to the very bottom).
 *
 * @param {Array<object>} deck - Shuffled deck, changed in place.
 * @returns {object} The swap card.
 */
function drawSwapCard(deck) {
  let card = deck.pop();
  while (card.rank === 'Joker') {
    // An index in 0 … length - 1 inserts before an existing card, so never on top.
    deck.splice(Math.floor(Math.random() * deck.length), 0, card);
    card = deck.pop();
  }
  return card;
}

/**
 * Turns up the swap card, then deals 15 cards to the first player and 14 to the others.
 *
 * @param {Array<object>} deck - Shuffled deck, changed in place.
 * @param {Array<string>} playerIds - Players in turn order.
 * @returns {object} `{ hands, drawPile, swapCard }`, hands keyed by player id.
 */
function dealCards(deck, playerIds) {
  const swapCard = drawSwapCard(deck);
  const hands = {};
  playerIds.forEach((id, index) => {
    const count = index === 0 ? 15 : 14;
    hands[id] = deck.splice(0, count);
  });
  return { hands, drawPile: deck, swapCard };
}

/**
 * Creates the state of a new round. The starting player moves one seat on
 * every round; the first player starts with 15 cards, in the discard phase.
 *
 * @param {Array<string>} playerIds - Active players in seat order.
 * @param {number} roundNumber - Round number, from 1.
 * @returns {object} The game state.
 */
function initGameState(playerIds, roundNumber) {
  const startIndex = (roundNumber - 1) % playerIds.length;
  const rotated = [
    ...playerIds.slice(startIndex),
    ...playerIds.slice(0, startIndex),
  ];

  const deck = shuffle(createDeck(playerIds.length));
  const { hands, drawPile, swapCard } = dealCards(deck, rotated);

  return {
    players: rotated,
    turnIndex: 0,
    phase: 'discard',
    hands,
    drawPile,
    discardPile: [],
    swapCard,
    isFirstTurn: true,
    discardDrawnCard: null,
    // Where the current player drew from this turn: 'deck' | 'discard' | 'swapCard' | null.
    drawSource: null,
    // Id of the card drawn this turn, so the drawer's client can mark it.
    drawnCardId: null,
    melds: [],
    meldCounter: 0,
    // A joker taken from a table meld this turn. It must be laid down again
    // before the player may discard.
    swappedJoker: null,
    swapCardDrawn: null,
    // The player who made their first meld this turn. If they also go out this
    // turn, it is a handolás.
    firstMeldTurnPlayer: null,
    usedLayOffThisTurn: false,
    // A meld or szúrás this turn, which the player may still take back.
    laidThisTurn: false,
    // Per player: handolás signalled this turn. Allows szúrás on the first-meld
    // turn; cancelling it takes those szúrás back (layOffHistory).
    goOutFromHandBid: Object.fromEntries(rotated.map((id) => [id, false])),
    layOffHistory: [],
    round: roundNumber,
    hasFirstMeld: Object.fromEntries(rotated.map((id) => [id, false])),
  };
}

/**
 * The part of the game state one player may see: their own hand, only the
 * card count of the others' hands, and only the top of the discard pile.
 *
 * @param {object} gameState - Full game state.
 * @param {string|number} userId - The viewing player.
 * @returns {object} The player's view.
 */
function getPlayerView(gameState, userId) {
  const hands = {};
  for (const [id, cards] of Object.entries(gameState.hands)) {
    hands[id] = String(id) === String(userId) ? cards : { count: cards.length };
  }

  // "A dobó halomban senki sem turkálhat": only the top card is sent.
  const { discardPile } = gameState;
  return {
    players: gameState.players,
    turnIndex: gameState.turnIndex,
    phase: gameState.phase,
    round: gameState.round,
    turnTimerStartedAt: gameState.turnTimerStartedAt,
    hands,
    drawPile: { remaining: gameState.drawPile.length },
    discardTop: discardPile.length > 0 ? discardPile[discardPile.length - 1] : null,
    discardCount: discardPile.length,
    swapCard: gameState.swapCard,
    melds: gameState.melds,
    isFirstTurn: gameState.isFirstTurn,
    hasFirstMeld: gameState.hasFirstMeld,
    firstMeldTurnPlayer: gameState.firstMeldTurnPlayer,
    goOutFromHandBid: gameState.goOutFromHandBid,
    discardDrawnCard: gameState.discardDrawnCard,
    swapCardDrawn: gameState.swapCardDrawn,
    swappedJoker: gameState.swappedJoker,
    laidThisTurn: gameState.laidThisTurn,
    // A card drawn from the deck is hidden information: only the drawer learns
    // which card in their hand is the new one.
    drawnCardId: String(gameState.players[gameState.turnIndex]) === String(userId)
      ? gameState.drawnCardId
      : null,
  };
}

/**
 * Whether natural cards at the given rank indices, plus jokers in the missing
 * places, can form a run of exactly totalLen consecutive ranks. It looks for a
 * window [start, start + totalLen - 1] that holds every natural card and stays
 * inside the rank range: 0 … 12 with a high Ace, -1 … 11 with a low Ace.
 *
 * @param {Array<number>} rankIndices - RANK_ORDER indices of the natural cards.
 * @param {number} totalLen - Number of cards in the run, jokers included.
 * @param {boolean} lowAce - True when the Ace is index -1 (A-2-3).
 * @returns {boolean} True when such a run exists.
 */
function canFormRun(rankIndices, totalLen, lowAce) {
  if (new Set(rankIndices).size !== rankIndices.length) return false;

  const minIdx = Math.min(...rankIndices);
  const maxIdx = Math.max(...rankIndices);
  const span = maxIdx - minIdx + 1;
  if (span > totalLen) return false;

  const lo = lowAce ? -1 : 0;
  const hi = lowAce ? 11 : 12;
  if (totalLen > hi - lo + 1) return false;

  // The window must start at or below the lowest natural card, and end at or
  // above the highest one, without leaving [lo, hi].
  const minStart = Math.max(lo, maxIdx - totalLen + 1);
  const maxStart = Math.min(minIdx, hi - totalLen + 1);
  return minStart <= maxStart;
}

/**
 * A set: 3-4 cards of the same rank and different suits ("egy csoportban nem
 * szerepelhet két azonos színű kártya"), with at most one joker.
 *
 * @param {Array<object>} cards - The group.
 * @returns {boolean} True when it is a valid set.
 */
function isValidSet(cards) {
  if (cards.length < 3 || cards.length > 4) return false;
  const jokers = cards.filter((c) => c.rank === 'Joker');
  if (jokers.length > 1) return false;
  const natural = cards.filter((c) => c.rank !== 'Joker');
  if (natural.length === 0) return false;
  const { rank } = natural[0];
  if (!natural.every((c) => c.rank === rank)) return false;
  const suits = natural.map((c) => c.suit);
  return new Set(suits).size === natural.length;
}

/**
 * A run: 3 or more consecutive ranks of one suit, with at most one joker in a
 * missing place. The Ace is either low (A-2-3) or high (Q-K-A), never both,
 * so K-A-2 is not a run.
 *
 * @param {Array<object>} cards - The group.
 * @returns {boolean} True when it is a valid run.
 */
function isValidRun(cards) {
  if (cards.length < 3) return false;
  const jokers = cards.filter((c) => c.rank === 'Joker');
  if (jokers.length > 1) return false;
  const natural = cards.filter((c) => c.rank !== 'Joker');
  if (natural.length === 0) return false;

  const { suit } = natural[0];
  if (!suit) return false;
  if (!natural.every((c) => c.suit === suit)) return false;

  const highIndices = natural.map((c) => RANK_ORDER.indexOf(c.rank));
  if (canFormRun(highIndices, cards.length, false)) return true;

  if (natural.some((c) => c.rank === 'Ace')) {
    const lowIndices = highIndices.map((i) => (i === 12 ? -1 : i));
    if (canFormRun(lowIndices, cards.length, true)) return true;
  }

  return false;
}

/**
 * @param {Array<object>} cards - The group.
 * @returns {boolean} True when it is a valid set or a valid run.
 */
function isValidMeld(cards) {
  return isValidSet(cards) || isValidRun(cards);
}

/**
 * @param {number} index - A run position: a RANK_ORDER index, or -1 for the low Ace.
 * @returns {string|undefined} The rank at that position.
 */
function rankAt(index) {
  return index === -1 ? 'Ace' : RANK_ORDER[index];
}

/**
 * Where a run in table order begins: the position of its first card. An Ace is
 * low (-1) at the start of a run (A-2-3) and high (12) at its end (Q-K-A).
 *
 * @param {Array<object>} cards - A run in table order.
 * @returns {number} The position of the first card.
 */
function runStart(cards) {
  const pos = cards.findIndex((c) => c.rank !== 'Joker');
  const { rank } = cards[pos];
  if (rank !== 'Ace') return RANK_ORDER.indexOf(rank) - pos;
  return (pos === cards.length - 1 ? 12 : -1) - pos;
}

/**
 * Orders a meld for display. For a run this order is kept on the table from
 * then on, so it also decides which card the joker stands for.
 * Set: by suit (clubs, diamonds, hearts, spades), the joker last.
 * Run: by rank, the Ace low only when the run is valid only that way. The joker
 * goes into the gap between the natural cards; without a gap it goes to the high
 * end, or to the low end when the run already ends with the Ace.
 *
 * @param {Array<object>} cards - A valid meld.
 * @param {string} type - 'set' or 'run'.
 * @returns {Array<object>} A new, ordered array.
 */
function sortMeldCards(cards, type) {
  const jokers = cards.filter((c) => c.rank === 'Joker');
  const natural = cards.filter((c) => c.rank !== 'Joker');

  if (type === 'set') {
    const sorted = [...natural].sort(
      (a, b) => SUIT_ORDER.indexOf(a.suit) - SUIT_ORDER.indexOf(b.suit),
    );
    return [...sorted, ...jokers];
  }

  // Checking for a 2 is not enough: in A-Joker-3 the joker stands for the 2.
  const hasAce = natural.some((c) => c.rank === 'Ace');
  const highIndices = natural.map((c) => RANK_ORDER.indexOf(c.rank));
  const lowAce = hasAce && !canFormRun(highIndices, cards.length, false);
  const getIdx = (c) => (lowAce && c.rank === 'Ace' ? -1 : RANK_ORDER.indexOf(c.rank));

  const sorted = [...natural].sort((a, b) => getIdx(a) - getIdx(b));
  if (jokers.length === 0) return sorted;

  let insertAt = sorted.length;
  for (let i = 0; i < sorted.length - 1; i += 1) {
    if (getIdx(sorted[i + 1]) - getIdx(sorted[i]) > 1) {
      insertAt = i + 1;
      break;
    }
  }
  if (insertAt === sorted.length && sorted.length > 0
    && sorted[sorted.length - 1].rank === 'Ace' && !lowAce) {
    insertAt = 0;
  }

  const result = [...sorted];
  result.splice(insertAt, 0, jokers[0]);
  return result;
}

/**
 * Point value of a meld for the 51-point first-meld minimum. A joker counts as
 * the card it stands for ("a dzsókereket a helyettesített lap értékével
 * számoljuk"), not 15; in a run, as the card at its place in sortMeldCards' order.
 *
 * @param {Array<object>} cards - A valid meld.
 * @returns {number} The points.
 */
function meldValueForMinimum(cards) {
  const natural = cards.filter((c) => c.rank !== 'Joker');
  const naturalValue = natural.reduce((sum, c) => sum + c.value, 0);
  if (natural.length === cards.length) return naturalValue;

  if (isValidSet(cards)) {
    return naturalValue + natural[0].value;
  }

  const ordered = sortMeldCards(cards, 'run');
  const jokerAt = runStart(ordered) + ordered.findIndex((c) => c.rank === 'Joker');
  return naturalValue + cardValue(rankAt(jokerAt));
}

/**
 * Szúrás: where a card from the hand goes on a table meld.
 * The natural card that the meld's joker stands for takes the joker's place, and
 * the joker goes to the hand ("a természetes lap lerakásával felveheti a
 * dzsókert"); in a set only beside three natural cards ("Három lapos csoportból
 * nem vehető fel a dzsóker!"). Other cards extend a run at one of its ends, or
 * fill a set up to four cards.
 *
 * @param {object} meld - Table meld `{ type, cards }`, a run in table order.
 * @param {object} card - The card from the hand.
 * @param {string} [end] - For a joker on a run: 'low' or 'high', the end it goes to.
 * @returns {object|null} `{ cards, takenJoker }`: the meld's new cards and the
 *   joker that goes to the hand (or null); null when the card does not fit.
 */
function layOffCard(meld, card, end) {
  const joker = meld.cards.find((c) => c.rank === 'Joker') ?? null;
  const natural = meld.cards.filter((c) => c.rank !== 'Joker');
  const placed = (cards, takenJoker = null) => ({ cards, takenJoker });

  if (meld.type === 'set') {
    if (card.rank === 'Joker') {
      return joker || meld.cards.length >= 4 ? null : placed([...meld.cards, card]);
    }
    if (card.rank !== natural[0].rank || natural.some((c) => c.suit === card.suit)) return null;
    if (joker && natural.length === 3) {
      return placed(sortMeldCards([...natural, card], 'set'), joker);
    }
    return meld.cards.length >= 4 ? null : placed(sortMeldCards([...meld.cards, card], 'set'));
  }

  // A run covers the positions first..last; an Ace may be low or high, not both.
  const first = runStart(meld.cards);
  const last = first + meld.cards.length - 1;
  const fits = (from, to) => from >= -1 && to <= 12 && !(from === -1 && to === 12);

  if (card.rank === 'Joker') {
    if (joker) return null;
    if (end === 'low' && fits(first - 1, last)) return placed([card, ...meld.cards]);
    if (end === 'high' && fits(first, last + 1)) return placed([...meld.cards, card]);
    return null;
  }

  if (card.suit !== natural[0].suit) return null;
  if (joker && rankAt(first + meld.cards.indexOf(joker)) === card.rank) {
    return placed(meld.cards.map((c) => (c === joker ? card : c)), joker);
  }
  if (rankAt(first - 1) === card.rank && fits(first - 1, last)) {
    return placed([card, ...meld.cards]);
  }
  if (rankAt(last + 1) === card.rank && fits(first, last + 1)) {
    return placed([...meld.cards, card]);
  }
  return null;
}

/**
 * Points of a finished round (lower is better):
 *
 *   Normal win:   winner -20, players who laid down: hand value, the others: 100
 *   Handolás:     winner -40, players who laid down: 2 × hand value, the others: 200
 *   Szúró hand:   scored as a normal win (handolás with szúrás in the same turn)
 *
 * Hand values: number cards their face value, J/Q/K 10, Ace 11, Joker 15.
 *
 * @param {object} gs - Game state at the end of the round.
 * @param {string} winnerId - The player who went out.
 * @param {boolean} isGoOutFromHand - The winner went out with handolás.
 * @param {boolean} isGoOutFromHandWithLayOff - ... and laid off in that turn.
 * @returns {object} Points by player id.
 */
function calculateRoundScores(gs, winnerId, isGoOutFromHand, isGoOutFromHandWithLayOff) {
  const scores = {};
  const winner = String(winnerId);
  const doubles = isGoOutFromHand && !isGoOutFromHandWithLayOff;
  for (const playerId of gs.players) {
    const strId = String(playerId);
    if (strId === winner) {
      scores[strId] = doubles ? -40 : -20;
    } else {
      const neverLaid = !gs.hasFirstMeld[strId];
      if (neverLaid) {
        scores[strId] = doubles ? 200 : 100;
      } else {
        const handValue = gs.hands[strId].reduce((sum, c) => sum + c.value, 0);
        scores[strId] = doubles ? handValue * 2 : handValue;
      }
    }
  }
  return scores;
}

module.exports = {
  createDeck,
  dealCards,
  drawSwapCard,
  initGameState,
  getPlayerView,
  shuffle,
  isValidMeld,
  isValidSet,
  isValidRun,
  meldValueForMinimum,
  sortMeldCards,
  layOffCard,
  calculateRoundScores,
};
