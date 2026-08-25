/**
 * Phase 8 Strategy Experiment Lab REST API Client Service
 * Handles creation, listing, sensitivity, and heatmap REST calls to backend server with authenticated session headers.
 */

import { getAuthHeaders } from './accountService.js';

const API_BASE_URL = 'http://localhost:5050/api/experiments';

export async function runExperimentAPI(payload = {}) {
  try {
    const res = await fetch(`${API_BASE_URL}/run`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function fetchExperimentsAPI() {
  try {
    const res = await fetch(API_BASE_URL, {
      headers: getAuthHeaders(),
    });
    return await res.json();
  } catch (err) {
    return { success: false, experiments: [] };
  }
}

export async function runSensitivityAPI(payload = {}) {
  try {
    const res = await fetch(`${API_BASE_URL}/sensitivity`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}
