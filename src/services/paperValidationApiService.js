/**
 * Phase 12 Paper Validation REST API Client Service
 * Handles REST calls to /api/paper/validation/center and /api/paper/validation/snapshot endpoints.
 */

const BASE_URL = 'http://localhost:5050/api/paper/validation';
const DEFAULT_HEADERS = {
  'Content-Type': 'application/json',
  'x-session-token': 'SESSION-DEFAULT-492104',
};

export async function fetchPaperValidationCenterAPI() {
  try {
    const res = await fetch(`${BASE_URL}/center`, { headers: DEFAULT_HEADERS });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function savePaperValidationSnapshotAPI() {
  try {
    const res = await fetch(`${BASE_URL}/snapshot`, { method: 'POST', headers: DEFAULT_HEADERS });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}
