/**
 * Authentication and Password Security Service
 * Implements cryptographic password hashing (salt + scrypt), constant-time comparison,
 * email normalization, and secure session token generation.
 */

import crypto from 'crypto';

/**
 * Normalizes email address (trims and converts to lowercase)
 */
export function normalizeEmail(email) {
  if (typeof email !== 'string') return '';
  return email.trim().toLowerCase();
}

/**
 * Validates password strength:
 * - Minimum 8 characters
 * - At least one uppercase letter
 * - At least one lowercase letter
 * - At least one digit
 */
export function validatePasswordStrength(password) {
  if (typeof password !== 'string' || password.length < 8) {
    return { valid: false, reason: 'Password must be at least 8 characters long.' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, reason: 'Password must contain at least one uppercase letter.' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, reason: 'Password must contain at least one lowercase letter.' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, reason: 'Password must contain at least one numeric digit.' };
  }
  return { valid: true };
}

/**
 * Hashes a plaintext password asynchronously using salt + scrypt (non-blocking)
 * Format: scrypt:<salt_hex>:<hash_hex>
 */
export async function hashPasswordAsync(plaintextPassword) {
  if (typeof plaintextPassword !== 'string' || !plaintextPassword) {
    throw new Error('Password must be a non-empty string');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  return new Promise((resolve, reject) => {
    crypto.scrypt(plaintextPassword, salt, 64, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(`scrypt:${salt}:${derivedKey.toString('hex')}`);
    });
  });
}

/**
 * Hashes a plaintext password using salt + scrypt (synchronous fallback)
 * Format: scrypt:<salt_hex>:<hash_hex>
 */
export function hashPassword(plaintextPassword) {
  if (typeof plaintextPassword !== 'string' || !plaintextPassword) {
    throw new Error('Password must be a non-empty string');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(plaintextPassword, salt, 64);
  return `scrypt:${salt}:${derivedKey.toString('hex')}`;
}

/**
 * Verifies a plaintext password against a stored password hash asynchronously in constant time (non-blocking)
 */
export async function verifyPasswordAsync(plaintextPassword, storedHash) {
  if (typeof plaintextPassword !== 'string' || typeof storedHash !== 'string') {
    return false;
  }
  try {
    const parts = storedHash.split(':');
    if (parts.length !== 3 || parts[0] !== 'scrypt') {
      return false;
    }
    const salt = parts[1];
    const originalHash = Buffer.from(parts[2], 'hex');
    return new Promise((resolve) => {
      crypto.scrypt(plaintextPassword, salt, 64, (err, derivedKey) => {
        if (err || derivedKey.length !== originalHash.length) {
          return resolve(false);
        }
        resolve(crypto.timingSafeEqual(derivedKey, originalHash));
      });
    });
  } catch (err) {
    return false;
  }
}

/**
 * Verifies a plaintext password against a stored password hash in constant time (synchronous fallback)
 */
export function verifyPassword(plaintextPassword, storedHash) {
  if (typeof plaintextPassword !== 'string' || typeof storedHash !== 'string') {
    return false;
  }
  try {
    const parts = storedHash.split(':');
    if (parts.length !== 3 || parts[0] !== 'scrypt') {
      return false;
    }
    const salt = parts[1];
    const originalHash = Buffer.from(parts[2], 'hex');
    const derivedKey = crypto.scryptSync(plaintextPassword, salt, 64);

    if (derivedKey.length !== originalHash.length) {
      return false;
    }

    return crypto.timingSafeEqual(derivedKey, originalHash);
  } catch (err) {
    return false;
  }
}

/**
 * Session Expiration Configuration
 */
export const SESSION_TTL_SECONDS = 3600; // 1 hour access token
export const REFRESH_TTL_SECONDS = 30 * 86400; // 30 days refresh token

/**
 * Generates a cryptographically secure session token
 */
export function generateSessionToken() {
  return `SESSION-${crypto.randomBytes(32).toString('hex')}`;
}

/**
 * Generates a cryptographically secure refresh token
 */
export function generateRefreshToken() {
  return `REFRESH-${crypto.randomBytes(32).toString('hex')}`;
}

/**
 * Checks if a session record is expired
 */
export function isSessionExpired(sessionRecord, nowMs = Date.now()) {
  if (!sessionRecord) return true;
  if (!sessionRecord.expiresAt) return false; // Non-expiring demo session
  const expMs = typeof sessionRecord.expiresAt === 'number'
    ? sessionRecord.expiresAt
    : new Date(sessionRecord.expiresAt).getTime();
  return Number.isFinite(expMs) && expMs <= nowMs;
}

/**
 * ==========================================
 * AUTHENTICATION RATE LIMITING & ACCOUNT LOCKOUT
 * ==========================================
 */

export const IP_LOGIN_MAX_ATTEMPTS = 10;
export const IP_LOGIN_WINDOW_MS = 5 * 60 * 1000; // 5 minutes

export const EMAIL_LOCKOUT_MAX_ATTEMPTS = 5;
export const EMAIL_LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 minutes lockout

export const IP_REGISTER_MAX_ATTEMPTS = 5;
export const IP_REGISTER_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

const ipLoginAttemptsMap = new Map(); // ip -> [timestamps]
const emailLockoutMap = new Map(); // email -> { failedCount, lockedUntil }
const ipRegisterAttemptsMap = new Map(); // ip -> [timestamps]

/**
 * Checks if a login attempt is permitted for the given IP and email
 */
export function checkLoginRateLimit(ip = '127.0.0.1', email = '', nowMs = Date.now()) {
  const normEmail = (email || '').trim().toLowerCase();

  // 1. Check Email Lockout / Backoff
  if (normEmail && emailLockoutMap.has(normEmail)) {
    const record = emailLockoutMap.get(normEmail);
    if (record.lockedUntil && record.lockedUntil > nowMs) {
      const remainingSec = Math.ceil((record.lockedUntil - nowMs) / 1000);
      return {
        allowed: false,
        error: `Account temporarily locked due to multiple failed login attempts. Please try again in ${remainingSec} seconds.`,
        retryAfterSeconds: remainingSec,
        reason: 'ACCOUNT_LOCKED',
      };
    }
  }

  // 2. Check IP Rate Limit
  if (ip) {
    const timestamps = (ipLoginAttemptsMap.get(ip) || []).filter((t) => nowMs - t < IP_LOGIN_WINDOW_MS);
    ipLoginAttemptsMap.set(ip, timestamps);
    if (timestamps.length >= IP_LOGIN_MAX_ATTEMPTS) {
      const oldestTs = timestamps[0];
      const remainingSec = Math.ceil((oldestTs + IP_LOGIN_WINDOW_MS - nowMs) / 1000);
      return {
        allowed: false,
        error: `Too many login attempts from this IP address. Please try again in ${remainingSec} seconds.`,
        retryAfterSeconds: remainingSec,
        reason: 'IP_RATE_LIMITED',
      };
    }
  }

  return { allowed: true };
}

/**
 * Records the outcome of a login attempt
 */
export function recordLoginAttempt(ip = '127.0.0.1', email = '', success = false, nowMs = Date.now()) {
  const normEmail = (email || '').trim().toLowerCase();

  if (success) {
    // Reset email failed count on successful login
    if (normEmail) {
      emailLockoutMap.delete(normEmail);
    }
  } else {
    // Record failed attempt on IP
    if (ip) {
      const timestamps = (ipLoginAttemptsMap.get(ip) || []).filter((t) => nowMs - t < IP_LOGIN_WINDOW_MS);
      timestamps.push(nowMs);
      ipLoginAttemptsMap.set(ip, timestamps);
    }

    // Increment email failed count
    if (normEmail) {
      const record = emailLockoutMap.get(normEmail) || { failedCount: 0, lockedUntil: null };
      record.failedCount += 1;
      if (record.failedCount >= EMAIL_LOCKOUT_MAX_ATTEMPTS) {
        record.lockedUntil = nowMs + EMAIL_LOCKOUT_DURATION_MS;
      }
      emailLockoutMap.set(normEmail, record);
    }
  }
}

/**
 * Checks if a registration attempt is permitted for the given IP
 */
export function checkRegisterRateLimit(ip = '127.0.0.1', nowMs = Date.now()) {
  if (ip) {
    const timestamps = (ipRegisterAttemptsMap.get(ip) || []).filter((t) => nowMs - t < IP_REGISTER_WINDOW_MS);
    ipRegisterAttemptsMap.set(ip, timestamps);
    if (timestamps.length >= IP_REGISTER_MAX_ATTEMPTS) {
      const oldestTs = timestamps[0];
      const remainingSec = Math.ceil((oldestTs + IP_REGISTER_WINDOW_MS - nowMs) / 1000);
      return {
        allowed: false,
        error: `Registration limit reached for this IP address. Please try again in ${remainingSec} seconds.`,
        retryAfterSeconds: remainingSec,
        reason: 'IP_REGISTER_RATE_LIMITED',
      };
    }
  }
  return { allowed: true };
}

/**
 * Records a registration attempt
 */
export function recordRegisterAttempt(ip = '127.0.0.1', nowMs = Date.now()) {
  if (ip) {
    const timestamps = (ipRegisterAttemptsMap.get(ip) || []).filter((t) => nowMs - t < IP_REGISTER_WINDOW_MS);
    timestamps.push(nowMs);
    ipRegisterAttemptsMap.set(ip, timestamps);
  }
}

/**
 * Resets all in-memory rate limits (for test suites)
 */
export function resetAuthRateLimits() {
  ipLoginAttemptsMap.clear();
  emailLockoutMap.clear();
  ipRegisterAttemptsMap.clear();
}

