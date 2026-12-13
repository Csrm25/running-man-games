// Lightweight Multiplayer-Ready Session Core
// Separates player data, turn management, and round lifecycle from game-specific rendering/physics.
// Currently used for local single-player & AI opponents; ready for future online transport adapters.

/**
 * EXTENSION POINT (Future Multiplayer):
 * Replace or wrap `dispatchAction(action)` with a network transport (e.g., WebSocket)
 * to broadcast player turns/scores without rewriting game rules or 3D rendering.
 */

export function createPlayerRoster(initialPlayers = []) {
  const players = initialPlayers.map((p, idx) => ({
    id: p.id || `p_${idx + 1}`,
    name: p.name || `Player ${idx + 1}`,
    isHuman: Boolean(p.isHuman),
    score: Number(p.score) || 0,
    status: p.status || 'active' // 'active' | 'eliminated' | 'disconnected'
  }));

  return {
    getAll: () => players,
    getActive: () => players.filter((p) => p.status === 'active'),
    getById: (id) => players.find((p) => p.id === id) || null,
    addScore(id, delta) {
      const p = players.find((x) => x.id === id);
      if (p) p.score += Number(delta) || 0;
    },
    setStatus(id, status) {
      const p = players.find((x) => x.id === id);
      if (p) p.status = status;
    },
    shuffleOrder() {
      for (let i = players.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [players[i], players[j]] = [players[j], players[i]];
      }
    }
  };
}

export function createTurnManager(roster) {
  let turnIndex = 0;

  return {
    getCurrentPlayer() {
      const all = roster.getAll();
      return all[turnIndex] || null;
    },
    nextTurn() {
      const all = roster.getAll();
      if (all.length === 0) return null;
      for (let step = 1; step <= all.length; step += 1) {
        const idx = (turnIndex + step) % all.length;
        if (all[idx].status === 'active') {
          turnIndex = idx;
          return all[idx];
        }
      }
      return null;
    },
    reset() {
      turnIndex = 0;
    }
  };
}

export function createRoundManager({ totalRounds = 1 } = {}) {
  let round = 1;
  let phase = 'IDLE'; // 'IDLE' | 'COUNTDOWN' | 'PLAYING' | 'FINISHED'
  let settled = false;

  return {
    getState: () => ({ round, totalRounds, phase, settled }),
    startRound() {
      phase = 'PLAYING';
      settled = false;
    },
    markSettled() {
      if (settled) return false;
      settled = true;
      phase = 'FINISHED';
      return true;
    },
    advanceRound() {
      if (round >= totalRounds) return false;
      round += 1;
      phase = 'IDLE';
      settled = false;
      return true;
    },
    reset() {
      round = 1;
      phase = 'IDLE';
      settled = false;
    }
  };
}
