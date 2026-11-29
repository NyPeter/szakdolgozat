const { getPlayerView } = require('./gameEngine');

// In-memory settings for waiting rooms: gameId -> { maxPlayers, password }
const roomSettings = new Map();
// Active game states: gameId -> gameState object from initGameState
const gameStates = new Map();
// Per-game round tracking: gameId -> { playerIds, round, scores, roundHistory,
//   surrenderedPlayers, consecutiveTimeouts }
const gameRoundData = new Map();
// Active turn timers: gameId -> NodeJS.Timeout
const turnTimers = new Map();
// Waiting-room seats of disconnected players, kept for a short time so that a
// page reload does not count as leaving: `${gameId}:${userId}` -> NodeJS.Timeout
const leaveTimers = new Map();

/**
 * Settings of a waiting room, or the defaults when none were saved.
 *
 * @param {number} gameId - Room id.
 * @returns {object} `{ maxPlayers, password }`.
 */
function getRoomSettings(gameId) {
  return roomSettings.get(gameId) ?? { maxPlayers: 6, password: null };
}

// Copies of the game state: gameId -> gameState. turnSnapshots: at the start of the
// current turn, to roll the turn back (undo of a face-up draw, timeout with a
// half-finished turn). drawSnapshots: right after the turn's draw, to take back the
// turn's melds and szúrás while keeping the drawn card.
const turnSnapshots = new Map();
const drawSnapshots = new Map();

/**
 * Stops the turn timer of a game, if it has one.
 *
 * @param {number} gameId - Game id.
 */
function clearTurnTimer(gameId) {
  const t = turnTimers.get(gameId);
  if (t) { clearTimeout(t); turnTimers.delete(gameId); }
}

/**
 * Saves a deep copy of the game state as the state after the current turn's draw.
 *
 * @param {number} gameId - Game id.
 * @param {object} gs - Game state.
 */
function saveDrawSnapshot(gameId, gs) {
  drawSnapshots.set(gameId, structuredClone(gs));
}

/**
 * Saves a deep copy of the game state as the start of the current turn. It is
 * also the state after the draw until there is a draw: the first player of a
 * round starts without one.
 *
 * @param {number} gameId - Game id.
 * @param {object} gs - Game state.
 */
function saveTurnSnapshot(gameId, gs) {
  turnSnapshots.set(gameId, structuredClone(gs));
  saveDrawSnapshot(gameId, gs);
}

/**
 * Puts the state back to a saved copy. The object itself is kept (gameStates
 * holds a reference to it), only its contents are replaced.
 *
 * @param {Map} snapshots - turnSnapshots or drawSnapshots.
 * @param {number} gameId - Game id.
 * @param {object} gs - Game state to overwrite.
 * @returns {boolean} False when there is no snapshot.
 */
function restoreSnapshot(snapshots, gameId, gs) {
  const snapshot = snapshots.get(gameId);
  if (!snapshot) return false;
  Object.keys(gs).forEach((key) => { delete gs[key]; });
  Object.assign(gs, structuredClone(snapshot));
  return true;
}

/**
 * @param {number} gameId - Game id.
 * @param {object} gs - Game state to overwrite with the start of the turn.
 * @returns {boolean} False when there is no snapshot.
 */
function restoreTurnSnapshot(gameId, gs) {
  return restoreSnapshot(turnSnapshots, gameId, gs);
}

/**
 * @param {number} gameId - Game id.
 * @param {object} gs - Game state to overwrite with the state after the draw.
 * @returns {boolean} False when there is no snapshot.
 */
function restoreDrawSnapshot(gameId, gs) {
  return restoreSnapshot(drawSnapshots, gameId, gs);
}

/**
 * Frees everything kept in memory for a game that has ended.
 *
 * @param {number} gameId - Game id.
 */
function clearGameMemory(gameId) {
  clearTurnTimer(gameId);
  gameStates.delete(gameId);
  gameRoundData.delete(gameId);
  turnSnapshots.delete(gameId);
  drawSnapshots.delete(gameId);
}

/**
 * Sends one socket its player's view of the game state
 * (own hand visible, the others' hands as card counts).
 *
 * @param {object} socket - The player's socket.
 * @param {object} gs - Game state.
 * @param {object} [rd] - Round data (scores, surrendered players).
 */
function emitGameStateTo(socket, gs, rd) {
  const view = getPlayerView(gs, socket.user.id);
  if (rd) {
    view.scores = rd.scores;
    view.surrenderedPlayers = rd.surrenderedPlayers;
  }
  socket.emit('game:state', view);
}

/**
 * Sends every player in the room their own view of the game state.
 *
 * @param {object} io - Socket.IO server.
 * @param {number} gameId - Game id.
 * @param {object} gs - Game state.
 * @returns {Promise<void>}
 */
async function emitGameState(io, gameId, gs) {
  const rd = gameRoundData.get(gameId);
  const sockets = await io.in(`game:${gameId}`).fetchSockets();
  sockets.forEach((s) => emitGameStateTo(s, gs, rd));
}

module.exports = {
  roomSettings,
  gameStates,
  gameRoundData,
  turnTimers,
  leaveTimers,
  getRoomSettings,
  clearTurnTimer,
  saveTurnSnapshot,
  saveDrawSnapshot,
  restoreTurnSnapshot,
  restoreDrawSnapshot,
  clearGameMemory,
  emitGameStateTo,
  emitGameState,
};
