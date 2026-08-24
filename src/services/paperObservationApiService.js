/**
 * Phase 11 Paper Observation REST API Client Service
 * Handles REST calls to /api/paper/observation/live and /api/paper/observation/review endpoints.
 */

const BASE_URL = 'http://localhost:5050/api/paper/observation';
const DEFAULT_HEADERS = {
  'Content-Type': 'application/json',
  'x-session-token': 'SESSION-DEFAULT-492104',
};

export async function fetchLiveObservationAPI() {
  try {
    const res = await fetch(`${BASE_URL}/live`, { headers: DEFAULT_HEADERS });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function fetchObservationReviewAPI() {
  try {
    const res = await fetch(`${BASE_URL}/review`, { headers: DEFAULT_HEADERS });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}
