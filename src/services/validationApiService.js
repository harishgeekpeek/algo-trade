/**
 * Phase 10 Validation Center REST API Client Service
 * Handles REST calls to /api/validation/center endpoint.
 */

const BASE_URL = 'http://localhost:5050/api/validation';
const DEFAULT_HEADERS = {
  'Content-Type': 'application/json',
  'x-session-token': 'SESSION-DEFAULT-492104',
};

export async function fetchValidationCenterAuditAPI() {
  try {
    const res = await fetch(`${BASE_URL}/center`, { headers: DEFAULT_HEADERS });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}
