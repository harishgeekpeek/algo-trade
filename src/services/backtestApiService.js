/**
 * Backtest API Client Service
 * Interacts with backend REST API endpoints:
 * 1. POST /api/backtests/run (Execute Backtest)
 * 2. GET /api/backtests (List Backtests)
 * 3. GET /api/backtests/:id (Get Backtest Details)
 * 4. DELETE /api/backtests/:id (Delete Backtest)
 */

const BACKEND_API = 'http://localhost:5050/api/backtests';

export async function runBacktestAPI(config) {
  try {
    const res = await fetch(`${BACKEND_API}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    });
    const data = await res.json();
    return data;
  } catch (err) {
    return { success: false, error: err.message || 'Server connection failed.' };
  }
}

export async function fetchBacktestHistoryAPI() {
  try {
    const res = await fetch(`${BACKEND_API}`);
    const data = await res.json();
    return data;
  } catch (err) {
    return { success: false, error: err.message || 'Failed to fetch backtest history.' };
  }
}

export async function fetchBacktestDetailsAPI(backtestId) {
  try {
    const res = await fetch(`${BACKEND_API}/${encodeURIComponent(backtestId)}`);
    const data = await res.json();
    return data;
  } catch (err) {
    return { success: false, error: err.message || 'Failed to fetch backtest details.' };
  }
}

export async function deleteBacktestAPI(backtestId) {
  try {
    const res = await fetch(`${BACKEND_API}/${encodeURIComponent(backtestId)}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    return data;
  } catch (err) {
    return { success: false, error: err.message || 'Failed to delete backtest.' };
  }
}
