/**
 * Phase 7 Paper Analytics & Scorecard REST API Client Service
 * Handles REST calls to backend paper analytics endpoints: /api/paper/analytics/sessions/:id/scorecard.
 */

const API_BASE_URL = 'http://localhost:5050/api/paper/analytics';

export async function fetchPaperScorecardAPI(sessionId) {
  try {
    const res = await fetch(`${API_BASE_URL}/sessions/${sessionId}/scorecard`);
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}
