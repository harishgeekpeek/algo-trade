/**
 * Phase 9 Portfolio & Statistical Validation REST API Client Service
 * Handles REST calls to /api/portfolio/run and /api/statistical/analyze endpoints with authenticated session headers.
 */

import { getAuthHeaders } from './accountService.js';

const BASE_URL = 'http://localhost:5050/api';

export async function runPortfolioLabAPI(payload = {}) {
  try {
    const res = await fetch(`${BASE_URL}/portfolio/run`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function analyzeStatisticalSignificanceAPI(payload = {}) {
  try {
    const res = await fetch(`${BASE_URL}/statistical/analyze`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}
