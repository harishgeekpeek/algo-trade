/**
 * Phase 7 Paper Analytics & Scorecard REST API Client Service
 * Handles REST calls to backend paper analytics endpoints with authenticated session headers: /api/paper/analytics/sessions/:id/scorecard.
 */

import { getAuthHeaders } from './accountService.js';

const API_BASE_URL = 'http://localhost:5050/api/paper/analytics';

export async function fetchPaperScorecardAPI(sessionId) {
  try {
    const res = await fetch(`${API_BASE_URL}/sessions/${sessionId}/scorecard`, {
      headers: getAuthHeaders(),
    });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}
