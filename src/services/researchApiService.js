/**
 * Research & Optimization API Service (Phase 5)
 * Handles REST calls to backend research endpoints with authenticated session headers:
 * /api/research/optimize, /api/research/walk-forward, /api/research/monte-carlo,
 * /api/research/compare, and /api/research/history.
 */

import { getAuthHeaders } from './accountService.js';

const API_BASE_URL = 'http://localhost:5050/api/research';

export async function runOptimizationAPI(payload = {}) {
  try {
    const res = await fetch(`${API_BASE_URL}/optimize`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function runWalkForwardAPI(payload = {}) {
  try {
    const res = await fetch(`${API_BASE_URL}/walk-forward`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function runMonteCarloAPI(payload = {}) {
  try {
    const res = await fetch(`${API_BASE_URL}/monte-carlo`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function runStrategyComparisonAPI(payload = {}) {
  try {
    const res = await fetch(`${API_BASE_URL}/compare`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function fetchOptimizationHistoryAPI() {
  try {
    const res = await fetch(`${API_BASE_URL}/history`, {
      headers: getAuthHeaders(),
    });
    return await res.json();
  } catch (err) {
    return { success: false, history: [] };
  }
}
