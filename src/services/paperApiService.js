/**
 * Paper Trading REST API Client Service (Phase 6)
 * Handles paper trading session creation, control actions (START/PAUSE/STOP),
 * historical replay mode, and backtest vs paper deviation fetching.
 */

const API_BASE_URL = 'http://localhost:5050/api/paper';

export async function createPaperSessionAPI(payload = {}) {
  try {
    const res = await fetch(`${API_BASE_URL}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function fetchPaperSessionsAPI() {
  try {
    const res = await fetch(`${API_BASE_URL}/sessions`);
    return await res.json();
  } catch (err) {
    return { success: false, sessions: [] };
  }
}

export async function fetchPaperSessionStateAPI(sessionId) {
  try {
    const res = await fetch(`${API_BASE_URL}/sessions/${sessionId}`);
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function sendPaperSessionActionAPI(sessionId, action) {
  try {
    const res = await fetch(`${API_BASE_URL}/sessions/${sessionId}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function runHistoricalReplayAPI(payload = {}) {
  try {
    const res = await fetch(`${API_BASE_URL}/sessions/replay/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}
