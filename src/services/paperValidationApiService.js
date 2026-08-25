/**
 * Phase 12 Paper Validation REST API Client Service
 * Handles REST calls to /api/paper/validation/center and /api/paper/validation/snapshot endpoints with authenticated session headers.
 */

import { getAuthHeaders } from './accountService.js';

const BASE_URL = 'http://localhost:5050/api/paper/validation';

export async function fetchPaperValidationCenterAPI() {
  try {
    const res = await fetch(`${BASE_URL}/center`, { headers: getAuthHeaders() });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function savePaperValidationSnapshotAPI() {
  try {
    const res = await fetch(`${BASE_URL}/snapshot`, { method: 'POST', headers: getAuthHeaders() });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}
