/**
 * Phase 10 Validation Center REST API Client Service
 * Handles REST calls to /api/validation/center endpoint with authenticated session headers.
 */

import { getAuthHeaders } from './accountService.js';

const BASE_URL = 'http://localhost:5050/api/validation';

export async function fetchValidationCenterAuditAPI() {
  try {
    const res = await fetch(`${BASE_URL}/center`, { headers: getAuthHeaders() });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}
