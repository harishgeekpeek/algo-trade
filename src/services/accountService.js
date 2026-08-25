/**
 * Account & Token Ledger Service (MongoDB Connected)
 * Syncs account profile, open positions, closed trades, and audit ledger directly with MongoDB localhost:5050
 * Enforces authenticated session headers across all requests.
 */

const API_BASE = 'http://localhost:5050/api';
const LOCAL_STORAGE_KEY = 'algo_trader_account_v2';
const AUTH_TOKEN_KEY = 'algo_trader_auth_session_token';
const REFRESH_TOKEN_KEY = 'algo_trader_auth_refresh_token';

export const DEFAULT_ACCOUNT = {
  username: 'Trader Harish',
  accountId: `ACT-492104`,
  createdAt: new Date().toLocaleDateString('en-IN'),
  tokenBalance: 100000,
  initialTokens: 100000,
  positions: [],
  tradeHistory: [],
  ledger: [
    {
      id: `TX-1001`,
      timestamp: new Date().toLocaleString('en-IN'),
      type: 'ACCOUNT_CREATED',
      description: 'Account Created in MongoDB',
      amount: 100000,
      balanceAfter: 100000,
    },
  ],
  realizedPnL: 0,
  winCount: 0,
  lossCount: 0,
};

/**
 * Session & Refresh Token Management
 */
export function getSessionToken() {
  try {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    if (token) return token;
  } catch (err) {}
  return null;
}

export function getRefreshToken() {
  try {
    const rToken = localStorage.getItem(REFRESH_TOKEN_KEY);
    if (rToken) return rToken;
  } catch (err) {}
  return null;
}

export function setSessionToken(token, refreshToken = null) {
  try {
    if (token) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(AUTH_TOKEN_KEY);
    }
    if (refreshToken) {
      localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
    }
  } catch (err) {}
}

export function clearSessionToken() {
  try {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  } catch (err) {}
}

export function getAuthHeaders() {
  const token = getSessionToken();
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
    headers['x-session-token'] = token;
  }
  return headers;
}

/**
 * Refresh Access Token API
 */
export async function refreshAuthTokenAPI() {
  try {
    const refreshToken = getRefreshToken();
    if (!refreshToken) return { success: false, error: 'No refresh token available.' };

    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    const data = await res.json();
    if (res.ok && data.success && data.token) {
      setSessionToken(data.token, data.refreshToken || refreshToken);
      return { success: true, token: data.token };
    }
    clearSessionToken();
    return { success: false, error: data.error || 'Token refresh failed.' };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Authentication API Endpoints
 */
export async function registerUserAPI(name, email, password) {
  try {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    });
    const data = await res.json();
    if (res.ok && data.success) {
      setSessionToken(data.token, data.refreshToken);
      return { success: true, user: data.user, token: data.token, refreshToken: data.refreshToken };
    }
    return { success: false, error: data.error || 'Registration failed' };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function loginUserAPI(email, password) {
  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (res.ok && data.success) {
      setSessionToken(data.token, data.refreshToken);
      return { success: true, user: data.user, token: data.token, refreshToken: data.refreshToken };
    }
    return { success: false, error: data.error || 'Login failed' };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function logoutUserAPI() {
  try {
    await fetch(`${API_BASE}/auth/logout`, {
      method: 'POST',
      headers: getAuthHeaders(),
    });
  } catch (err) {}
  clearSessionToken();
  return { success: true };
}

export async function getCurrentUserAPI() {
  try {
    let res = await fetch(`${API_BASE}/auth/me`, {
      method: 'GET',
      headers: getAuthHeaders(),
    });

    // If access token expired (401), automatically attempt token refresh using refresh token
    if (res.status === 401) {
      const refreshResult = await refreshAuthTokenAPI();
      if (refreshResult.success) {
        // Retry with refreshed access token
        res = await fetch(`${API_BASE}/auth/me`, {
          method: 'GET',
          headers: getAuthHeaders(),
        });
      } else {
        clearSessionToken();
        return { success: false, error: 'Session expired. Please log in again.' };
      }
    }

    if (res.ok) {
      const data = await res.json();
      return { success: true, user: data.user };
    }
  } catch (err) {}
  return { success: false };
}

export function getAccountStorageKey(userId) {
  return userId ? `algo_trader_account_${userId}` : 'algo_trader_account_guest';
}

/**
 * Save Account to User-Scoped LocalStorage (Isolated per User ID)
 */
export function saveAccount(accountState, userId = null) {
  try {
    const id = userId || accountState?.userId || accountState?.accountId || 'guest';
    const key = getAccountStorageKey(id);
    localStorage.setItem(key, JSON.stringify(accountState));
  } catch (err) {}
}

/**
 * Fetch Account State strictly from MongoDB API (Authoritative Ledger)
 * with user-scoped offline fallback
 */
export async function fetchMongoDBAccount(userId = null) {
  try {
    let res = await fetch(`${API_BASE}/account`, {
      headers: getAuthHeaders(),
    });

    if (res.status === 401) {
      const refreshResult = await refreshAuthTokenAPI();
      if (refreshResult.success) {
        res = await fetch(`${API_BASE}/account`, {
          headers: getAuthHeaders(),
        });
      }
    }

    if (res.ok) {
      const data = await res.json();
      const id = userId || data?.userId || data?.accountId || 'guest';
      saveAccount(data, id);
      return { success: true, account: data };
    }
  } catch (err) {
    console.warn('MongoDB API offline, using user-scoped storage fallback:', err.message);
  }

  const id = userId || 'guest';
  const key = getAccountStorageKey(id);
  const localData = localStorage.getItem(key);
  if (localData) {
    try {
      return { success: false, account: JSON.parse(localData) };
    } catch (e) {}
  }
  return { success: false, account: DEFAULT_ACCOUNT };
}

/**
 * Update Username in MongoDB
 */
export async function updateUsernameMongoDB(username) {
  try {
    await fetch(`${API_BASE}/account/username`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ username }),
    });
  } catch (e) {}
}

/**
 * Top-Up Tokens in MongoDB
 */
export async function topUpTokensMongoDB(amount) {
  try {
    const res = await fetch(`${API_BASE}/account/topup`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ amount }),
    });
    if (res.ok) {
      return await fetchMongoDBAccount();
    }
  } catch (e) {}
  return null;
}

/**
 * Open Position in MongoDB
 */
export async function openPositionMongoDB(positionData) {
  try {
    const res = await fetch(`${API_BASE}/positions`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(positionData),
    });
    if (res.ok) {
      return await fetchMongoDBAccount();
    }
  } catch (e) {}
  return null;
}

/**
 * Close Position in MongoDB
 */
export async function closePositionMongoDB(positionId, exitPrice, reason) {
  try {
    const res = await fetch(`${API_BASE}/positions/close`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ positionId, exitPrice, reason }),
    });
    if (res.ok) {
      return await fetchMongoDBAccount();
    }
  } catch (e) {}
  return null;
}

/**
 * Reset Account in MongoDB
 */
export async function resetAccountMongoDB() {
  try {
    const res = await fetch(`${API_BASE}/account/reset`, {
      method: 'POST',
      headers: getAuthHeaders(),
    });
    if (res.ok) {
      return await fetchMongoDBAccount();
    }
  } catch (e) {}
  return null;
}

/**
 * Export Account Data as JSON Backup File
 */
export function exportAccountJSON(account) {
  const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(account, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute('href', dataStr);
  downloadAnchor.setAttribute('download', `${account.username.replace(/\s+/g, '_')}_algo_backup.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

/**
 * Export Trade History & Ledger as CSV Spreadsheet
 */
export function exportLedgerCSV(account) {
  let csvContent = 'data:text/csv;charset=utf-8,';
  csvContent += 'Transaction ID,Timestamp,Type,Description,Amount (Tokens),Balance After (Tokens)\n';

  account.ledger.forEach((row) => {
    csvContent += `"${row.id}","${row.timestamp}","${row.type}","${row.description}",${row.amount},${row.balanceAfter}\n`;
  });

  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute('href', encodeURI(csvContent));
  downloadAnchor.setAttribute('download', `${account.username.replace(/\s+/g, '_')}_ledger.csv`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}
