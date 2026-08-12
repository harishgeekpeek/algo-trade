/**
 * Account & Token Ledger Service (MongoDB Connected)
 * Syncs account profile, open positions, closed trades, and audit ledger directly with MongoDB localhost:27017
 * Compatible with Studio 3T GUI client!
 */

const API_BASE = 'http://localhost:5050/api';
const LOCAL_STORAGE_KEY = 'algo_trader_account_v2';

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
 * Save Account to LocalStorage fallback
 */
export function saveAccount(accountState) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(accountState));
  } catch (err) {}
}

/**
 * Fetch Account State from MongoDB API with LocalStorage fallback
 */
export async function fetchMongoDBAccount() {
  try {
    const res = await fetch(`${API_BASE}/account`);
    if (res.ok) {
      const data = await res.json();
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
      return { success: true, account: data };
    }
  } catch (err) {
    console.warn('MongoDB API offline, using local storage fallback:', err.message);
  }

  const localData = localStorage.getItem(LOCAL_STORAGE_KEY);
  if (localData) {
    return { success: false, account: JSON.parse(localData) };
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
      headers: { 'Content-Type': 'application/json' },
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
      headers: { 'Content-Type': 'application/json' },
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
      headers: { 'Content-Type': 'application/json' },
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
      headers: { 'Content-Type': 'application/json' },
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
    const res = await fetch(`${API_BASE}/account/reset`, { method: 'POST' });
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
